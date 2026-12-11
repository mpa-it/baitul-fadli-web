"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { rateLimit } from "@/lib/rate-limit";
import { purgeAccount } from "@/lib/account-deletion";
import { getCurrentUser } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { notifyAdminsOffSchedule, notifyAdminsPaymentConfirmed, notifyAdminsVoluntary } from "@/lib/notifications";
import {
  dbErrorMessage,
  failure,
  formObject,
  success,
  validationFailure,
  type ActionState,
} from "@/lib/action-state";
import { confirmPaymentSchema, offSchedulePaymentSchema, profileSchema, subscriptionSchema, voluntaryDonationSchema } from "@/lib/validation";

const NOT_LOGGED_IN = failure("Sesi Anda telah berakhir. Silakan masuk kembali.");

export async function updateProfileAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  const parsed = profileSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error?.code === "23505") return failure("Nomor HP sudah dipakai akun lain.", { phone: ["Nomor HP sudah dipakai akun lain."] });
  if (error) return failure(dbErrorMessage(error));
  revalidatePath("/akun", "layout");
  return success("Profil berhasil disimpan.");
}

export async function saveSubscriptionAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  const parsed = subscriptionSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();

  const { data: existing } = await supabase.from("donor_subscriptions").select("id").eq("user_id", user.id).maybeSingle();
  const { error } = existing
    ? await supabase
        .from("donor_subscriptions")
        .update({ ...parsed.data, status: "active" })
        .eq("id", existing.id)
    : await supabase.from("donor_subscriptions").insert({ ...parsed.data, user_id: user.id });
  if (error) return failure(dbErrorMessage(error));

  revalidatePath("/akun", "layout");
  return success(
    existing
      ? "Pengaturan infaq berhasil diperbarui."
      : "Alhamdulillah, Anda telah terdaftar sebagai donatur tetap. Jazakumullahu khairan!",
  );
}

export async function confirmPaymentAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  const parsed = confirmPaymentSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();
  const args = {
    p_period_id: parsed.data.period_id,
    p_note: parsed.data.note ?? undefined,
    p_amount: parsed.data.amount,
    p_account: parsed.data.account,
  };
  let { error } = await supabase.rpc("confirm_donation_payment", { ...args, p_paid_on: parsed.data.paid_on ?? undefined });
  // Database lama (belum ada parameter tanggal setor): ulangi tanpa tanggal setor.
  if (error?.code === "PGRST202") ({ error } = await supabase.rpc("confirm_donation_payment", args));
  if (error) return failure(dbErrorMessage(error));
  after(() => notifyAdminsPaymentConfirmed(parsed.data.period_id));
  revalidatePath("/akun", "layout");
  // Kartu komitmen akan hilang setelah status berubah, jadi tampilkan pesan di halaman tujuan.
  redirect(formData.get("via") === "konfirmasi" ? "/akun/konfirmasi?terkirim=1" : "/akun?konfirmasi=1");
}

export async function submitOffSchedulePaymentAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  const parsed = offSchedulePaymentSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();
  const { data: ids, error } = await supabase.rpc("submit_offschedule_payment", {
    p_periods: parsed.data.periods,
    p_account: parsed.data.account,
    p_paid_on: parsed.data.paid_on ?? undefined,
    p_note: parsed.data.note ?? undefined,
  });
  if (error) return failure(dbErrorMessage(error));
  if (ids?.length) after(() => notifyAdminsOffSchedule(ids));
  revalidatePath("/akun", "layout");
  redirect("/akun/konfirmasi?terkirim=1");
}

export async function submitVoluntaryDonationAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  const parsed = voluntaryDonationSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();
  const args = {
    p_category_id: parsed.data.category_id,
    p_amount: parsed.data.amount,
    p_account: parsed.data.account,
    p_note: parsed.data.note ?? undefined,
  };
  let { data: id, error } = await supabase.rpc("submit_voluntary_donation", { ...args, p_paid_on: parsed.data.paid_on ?? undefined });
  // Database lama (belum ada parameter tanggal setor): ulangi tanpa tanggal setor.
  if (error?.code === "PGRST202") ({ data: id, error } = await supabase.rpc("submit_voluntary_donation", args));
  if (error) return failure(dbErrorMessage(error));
  if (id) after(() => notifyAdminsVoluntary(id));
  revalidatePath("/akun/donasi-lain");
  redirect(formData.get("via") === "konfirmasi" ? "/akun/konfirmasi?terkirim=1" : "/akun/donasi-lain?terkirim=1");
}

/**
 * Konfirmasi transfer sederhana (tanggal, nominal, keterangan). Diarahkan otomatis:
 * ada komitmen yang belum dibayar -> dicatat untuk komitmen tertua; selain itu -> infaq/shodaqoh.
 * Pengurus dapat menyesuaikan jenis dan akun saat verifikasi.
 */
export async function submitTransferConfirmationAction(prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  formData.set("via", "konfirmasi");
  formData.set("account", "bsi");
  const supabase = await createClient();
  const { data: open } = await supabase
    .from("donation_periods")
    .select("id")
    .eq("user_id", user.id)
    .in("status", ["pending", "unpaid"])
    .order("due_date")
    .limit(1)
    .maybeSingle();
  if (open) {
    formData.set("period_id", open.id);
    return confirmPaymentAction(prev, formData);
  }
  const { data: cat } = await supabase
    .from("categories")
    .select("id")
    .eq("type", "income")
    .eq("is_active", true)
    .eq("donor_selectable", true)
    .order("sort_order")
    .order("name")
    .limit(1)
    .maybeSingle();
  if (!cat) return failure("Belum ada jenis infaq yang tersedia. Silakan hubungi pengurus masjid.");
  formData.set("category_id", cat.id);
  return submitVoluntaryDonationAction(prev, formData);
}

export async function createTelegramLinkAction(): Promise<ActionState & { url?: string }> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  if (!publicEnv.telegramBotUsername) return failure("Bot Telegram belum dikonfigurasi oleh pengurus.");
  const token = randomToken(24);
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_telegram_link_token", { p_token_hash: sha256Hex(token) });
  if (error) return failure(dbErrorMessage(error));
  return { ...success("Tautan dibuat."), url: `https://t.me/${publicEnv.telegramBotUsername}?start=${token}` };
}

export async function unlinkTelegramAction(): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  const supabase = await createClient();
  const { error } = await supabase.from("telegram_links").delete().eq("user_id", user.id);
  if (error) return failure(dbErrorMessage(error));
  revalidatePath("/akun", "layout");
  return success("Tautan Telegram telah diputuskan.");
}

/**
 * Hapus akun (hak pengguna atas data pribadinya — UU PDP).
 * Dihapus: profil, nomor HP, pengaturan infaq, riwayat komitmen, tautan
 * Telegram, foto bukti transfer. Tetap ada (anonim): transaksi pemasukan
 * masjid, karena bagian dari pembukuan yang sudah dilaporkan ke jamaah.
 */
export async function deleteAccountAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return NOT_LOGGED_IN;
  if (user.role === "admin") {
    return failure("Akun pengurus tidak dapat dihapus sendiri. Minta admin lain mencabut hak admin Anda terlebih dahulu.");
  }
  const password = String(formData.get("password") ?? "");
  if (!password) return failure("Masukkan kata sandi untuk konfirmasi.", { password: ["Wajib diisi."] });
  if (!(await rateLimit(`delete-account:${user.id}`, 5, 3600))) {
    return failure("Terlalu banyak percobaan. Silakan coba lagi 1 jam lagi.");
  }

  // Verifikasi kata sandi dengan klien terpisah (tidak mengubah sesi aktif)
  const verifier = createPublicClient();
  const { error: authError } = await verifier.auth.signInWithPassword({ email: user.email, password });
  if (authError) return failure("Kata sandi salah.", { password: ["Kata sandi salah."] });
  await verifier.auth.signOut().catch(() => {});

  const { ok } = await purgeAccount(user.id, { actorId: null, by: "self" });
  if (!ok) return failure("Gagal menghapus akun. Silakan coba lagi atau hubungi pengurus masjid.");
  const supabase = await createClient();
  await supabase.auth.signOut().catch(() => {});
  redirect("/masuk?akun-dihapus=1");
}
