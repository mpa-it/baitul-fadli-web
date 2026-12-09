import "server-only";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Apakah migrasi "dana belum masuk saldo" (kolom posted_at) sudah dijalankan? */
export async function postingEnabled(supabase: Supabase): Promise<boolean> {
  const { error } = await supabase.from("donation_periods").select("posted_at").limit(1);
  return !error;
}

export type UnpostedItem = {
  kind: "period" | "voluntary";
  id: string;
  userId: string;
  name: string;
  label: string;
  amount: number;
  account: string;
  paidOn: string | null;
  verifiedAt: string | null;
  sender?: string | null;
  adminRecorded?: boolean;
};

type VolRow = {
  id: string; user_id: string; amount: number; account_id: string; paid_on: string | null; verified_at: string | null;
  sender_name?: string | null; recorded_by_admin?: boolean | null;
  categories: { name: string } | null; profiles: { full_name: string } | null;
};

/** Antrean infaq lain; memakai kolom baru (pengirim/dicatat admin) bila migrasinya sudah dijalankan. */
async function voluntaryUnposted(supabase: Supabase): Promise<{ data: VolRow[] | null }> {
  const base = "id, user_id, amount, account_id, paid_on, verified_at";
  const rel = "categories(name), profiles!voluntary_donations_user_id_fkey(full_name)";
  const q = (cols: string) =>
    supabase.from("voluntary_donations").select(`${cols}, ${rel}`).eq("status", "verified").is("posted_at", null).order("verified_at").limit(200);
  const withNew = await q(`${base}, sender_name, recorded_by_admin`);
  if (!withNew.error) return { data: withNew.data as unknown as VolRow[] };
  const old = await q(base);
  return { data: (old.data as unknown as VolRow[] | null) ?? null };
}

/** Donasi yang sudah diverifikasi tetapi belum dimasukkan ke saldo (transaksi belum dibuat). */
export async function getUnposted(supabase: Supabase): Promise<UnpostedItem[]> {
  const [{ data: periods }, { data: vols }] = await Promise.all([
    supabase
      .from("donation_periods")
      .select("id, user_id, period_key, paid_amount, amount, paid_account, paid_on, verified_at, profiles!donation_periods_user_id_fkey(full_name)")
      .eq("status", "paid")
      .is("posted_at", null)
      .order("verified_at")
      .limit(200),
    voluntaryUnposted(supabase),
  ]);
  const out: UnpostedItem[] = [
    ...(periods ?? []).map((p) => ({
      kind: "period" as const,
      id: p.id,
      userId: p.user_id,
      name: p.profiles?.full_name || "(tanpa nama)",
      label: `Komitmen ${p.period_key}`,
      amount: Number(p.paid_amount ?? p.amount),
      account: p.paid_account ?? "bsi",
      paidOn: p.paid_on ?? null,
      verifiedAt: p.verified_at,
    })),
    ...(vols ?? []).map((v) => ({
      kind: "voluntary" as const,
      id: v.id,
      userId: v.user_id,
      name: v.profiles?.full_name || "(tanpa nama)",
      label: `Infaq lain: ${v.categories?.name ?? ""}`.trim(),
      amount: Number(v.amount),
      account: v.account_id,
      paidOn: v.paid_on ?? null,
      verifiedAt: v.verified_at,
      sender: v.sender_name ?? null,
      adminRecorded: v.recorded_by_admin ?? false,
    })),
  ];
  return out.sort((a, b) => (a.verifiedAt ?? "").localeCompare(b.verifiedAt ?? ""));
}

async function voluntaryPosted(supabase: Supabase, from: string, to: string) {
  const base = "id, user_id, amount, account_id, paid_on, verified_at, posted_at";
  const rel = "categories(name), profiles!voluntary_donations_user_id_fkey(full_name)";
  const q = (cols: string) =>
    supabase.from("voluntary_donations").select(`${cols}, ${rel}`).eq("status", "verified")
      .not("posted_at", "is", null).gte("posted_at", from).lte("posted_at", to).order("posted_at", { ascending: false }).limit(500);
  const withNew = await q(`${base}, sender_name, recorded_by_admin`);
  if (!withNew.error) return { data: withNew.data as unknown as Array<VolRow & { posted_at: string | null }> };
  const old = await q(base);
  return { data: (old.data as unknown as Array<VolRow & { posted_at: string | null }> | null) ?? null };
}

export type DonorTxItem = UnpostedItem & { posted: boolean; postedAt: string | null; sender: string | null; adminRecorded: boolean };

/**
 * Transaksi donatur terverifikasi: yang BELUM masuk saldo (semua) dan yang SUDAH masuk saldo
 * pada rentang tanggal verifikasi tertentu (start/end = tanggal YYYY-MM-DD, WIB).
 */
export async function getDonorTransactions(supabase: Supabase, start: string, end: string) {
  const from = `${start}T00:00:00+07:00`;
  const to = `${end}T23:59:59.999+07:00`;
  const [{ data: periods }, { data: vols }, unposted] = await Promise.all([
    supabase
      .from("donation_periods")
      .select("id, user_id, period_key, paid_amount, amount, paid_account, paid_on, verified_at, posted_at, profiles!donation_periods_user_id_fkey(full_name)")
      .eq("status", "paid")
      .not("posted_at", "is", null)
      .gte("posted_at", from)
      .lte("posted_at", to)
      .order("posted_at", { ascending: false })
      .limit(500),
    voluntaryPosted(supabase, from, to),
    getUnposted(supabase),
  ]);
  // Data sebelum migrasi tidak punya antrean: semua sudah masuk saldo.
  const belum: DonorTxItem[] = unposted.map((i) => ({ ...i, posted: false, postedAt: null, sender: i.sender ?? null, adminRecorded: i.adminRecorded ?? false }));
  const sudah: DonorTxItem[] = [
    ...(periods ?? []).map((p) => ({
      kind: "period" as const,
      id: p.id,
      userId: p.user_id,
      name: p.profiles?.full_name || "(tanpa nama)",
      label: `Komitmen ${p.period_key}`,
      amount: Number(p.paid_amount ?? p.amount),
      account: p.paid_account ?? "bsi",
      paidOn: p.paid_on ?? null,
      verifiedAt: p.verified_at,
      posted: true,
      postedAt: p.posted_at,
      sender: null,
      adminRecorded: false,
    })),
    ...(vols ?? []).map((v) => ({
      kind: "voluntary" as const,
      id: v.id,
      userId: v.user_id,
      name: v.profiles?.full_name || "(tanpa nama)",
      label: `Infaq: ${v.categories?.name ?? ""}`.trim(),
      amount: Number(v.amount),
      account: v.account_id,
      paidOn: v.paid_on ?? null,
      verifiedAt: v.verified_at,
      posted: true,
      postedAt: v.posted_at,
      sender: v.sender_name ?? null,
      adminRecorded: v.recorded_by_admin ?? false,
    })),
  ].sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
  return { belum, sudah };
}
