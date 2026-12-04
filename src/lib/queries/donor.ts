import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getDonorData(userId: string) {
  const supabase = await createClient();
  const cols = "id, period_key, due_date, amount, status, donor_note, donor_confirmed_at, verified_at, admin_note, proof_path, paid_amount";
  const loadPeriods = () =>
    supabase.from("donation_periods").select(`${cols}, paid_on`).eq("user_id", userId).order("due_date", { ascending: false }).limit(200);
  const [{ data: subscription }, first, { data: telegram }] = await Promise.all([
    supabase.from("donor_subscriptions").select("*").eq("user_id", userId).maybeSingle(),
    loadPeriods(),
    supabase.from("telegram_links").select("telegram_username, linked_at").eq("user_id", userId).maybeSingle(),
  ]);
  let periods: Array<NonNullable<typeof first.data>[number]> | null = first.data;
  if (first.error) {
    // Kompatibel dengan database yang belum menjalankan migrasi "setor di luar jadwal" (tanpa kolom paid_on).
    const { data } = await supabase.from("donation_periods").select(cols).eq("user_id", userId).order("due_date", { ascending: false }).limit(200);
    periods = (data ?? []).map((p) => ({ ...p, paid_on: null }));
  }
  return { subscription, periods: periods ?? [], telegram };
}
