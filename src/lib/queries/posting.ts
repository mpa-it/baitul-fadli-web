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
};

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
    supabase
      .from("voluntary_donations")
      .select("id, user_id, amount, account_id, paid_on, verified_at, categories(name), profiles!voluntary_donations_user_id_fkey(full_name)")
      .eq("status", "verified")
      .is("posted_at", null)
      .order("verified_at")
      .limit(200),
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
    })),
  ];
  return out.sort((a, b) => (a.verifiedAt ?? "").localeCompare(b.verifiedAt ?? ""));
}
