import "server-only";
import { createClient } from "@/lib/supabase/server";
import { jakartaToday } from "@/lib/schedule";

export type BoardStatus = "belum" | "dicek" | "sudah" | "belum_tempo" | "nonaktif";

export type BoardRow = {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  amount: number;
  frequency: "weekly" | "monthly";
  day_of_week: number | null;
  day_of_month: number | null;
  subStatus: "active" | "paused" | "stopped";
  hasTelegram: boolean;
  status: BoardStatus;
  /** total tagihan pada bulan ini dan yang sudah lunas */
  billed: number;
  paid: number;
  /** jatuh tempo terdekat pada bulan ini yang belum lunas (bila ada) */
  dueDate: string | null;
};

export type DonorBoard = {
  month: string;
  rows: BoardRow[];
  counts: Record<BoardStatus, number>;
  billedTotal: number;
  paidTotal: number;
};

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function currentMonth(): string {
  return jakartaToday().slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(last).padStart(2, "0")}` };
}

/** Status setiap penyumbang tetap pada satu bulan: belum bayar, menunggu dicek, sudah bayar, atau belum jatuh tempo. */
export async function getDonorBoard(month: string, q = ""): Promise<DonorBoard> {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);

  let subsQuery = supabase
    .from("donor_subscriptions")
    .select("id, user_id, amount, frequency, day_of_week, day_of_month, status, profiles!inner(full_name, phone, telegram_links(user_id))")
    .limit(1000);
  if (q) subsQuery = subsQuery.ilike("profiles.full_name", `%${q.replace(/[%_\\]/g, "\\$&")}%`);

  const [{ data: subs }, { data: periods }] = await Promise.all([
    subsQuery,
    supabase.from("donation_periods").select("user_id, amount, paid_amount, status, due_date").gte("due_date", start).lte("due_date", end).limit(10000),
  ]);

  const byUser = new Map<string, NonNullable<typeof periods>>();
  for (const p of periods ?? []) {
    const list = byUser.get(p.user_id) ?? [];
    list.push(p);
    byUser.set(p.user_id, list);
  }

  const counts: Record<BoardStatus, number> = { belum: 0, dicek: 0, sudah: 0, belum_tempo: 0, nonaktif: 0 };
  let billedTotal = 0;
  let paidTotal = 0;
  const rows: BoardRow[] = (subs ?? []).map((s) => {
    const list = byUser.get(s.user_id) ?? [];
    const open = list.filter((p) => p.status === "pending" || p.status === "unpaid");
    const waiting = list.filter((p) => p.status === "awaiting_verification");
    const done = list.filter((p) => p.status === "paid");
    let status: BoardStatus;
    if (s.status !== "active") status = "nonaktif";
    else if (!list.length) status = "belum_tempo";
    else if (open.length) status = "belum";
    else if (waiting.length) status = "dicek";
    else status = "sudah";
    const billed = list.reduce((sum, p) => sum + Number(p.amount), 0);
    const paid = done.reduce((sum, p) => sum + Number(p.paid_amount ?? p.amount), 0);
    if (s.status === "active") {
      billedTotal += billed;
      paidTotal += paid;
    }
    counts[status]++;
    return {
      id: s.id,
      user_id: s.user_id,
      name: s.profiles.full_name || "(tanpa nama)",
      phone: s.profiles.phone ?? "",
      amount: Number(s.amount),
      frequency: s.frequency,
      day_of_week: s.day_of_week,
      day_of_month: s.day_of_month,
      subStatus: s.status,
      hasTelegram: Boolean(s.profiles.telegram_links),
      status,
      billed,
      paid,
      dueDate: open.map((p) => p.due_date).sort()[0] ?? null,
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name, "id"));
  return { month, rows, counts, billedTotal, paidTotal };
}
