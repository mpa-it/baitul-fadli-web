import "server-only";
import { createServiceClient } from "@/lib/supabase/admin";
import { eventTimeLabel } from "@/lib/queries/events";
import { escapeHtml, sendTelegramMessage } from "@/lib/telegram";
import { formatDate, formatPeriodKey, formatRupiah } from "@/lib/format";
import { jakartaHour, jakartaToday } from "@/lib/schedule";
import { isRecurring, nextOccurrence, recurrenceLabel } from "@/lib/recurrence";
import { programStarted } from "@/lib/donation-info";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/server-env";

type Kind = "due" | "followup" | "manual";

export function reminderMessage(p: {
  fullName: string;
  amount: number | string;
  periodKey: string;
  dueDate: string;
  mosqueName: string;
  paymentInfo: string;
  kind: Kind;
}): string {
  const greeting = p.fullName ? `Bapak/Ibu <b>${escapeHtml(p.fullName)}</b>` : "Bapak/Ibu";
  const intro =
    p.kind === "followup"
      ? `Ini <b>pengingat kedua</b> infaq rutin ${escapeHtml(p.mosqueName)}. Mohon abaikan bila sudah membayar.`
      : `Ini pengingat infaq rutin ${escapeHtml(p.mosqueName)}.`;
  return [
    `Assalamu'alaikum, ${greeting} 🙏`,
    "",
    intro,
    "",
    `• Periode: <b>${escapeHtml(formatPeriodKey(p.periodKey))}</b>`,
    `• Nominal: <b>${escapeHtml(formatRupiah(p.amount))}</b>`,
    `• Jatuh tempo: ${escapeHtml(formatDate(p.dueDate, { weekday: true }))}`,
    "",
    p.paymentInfo ? `<b>Cara pembayaran:</b>\n${escapeHtml(p.paymentInfo)}\n` : null,
    `Setelah transfer, mohon buka menu <b>"Konfirmasi Transfer"</b> di aplikasi dan isi tanggal transfernya:`,
    `${publicEnv.siteUrl}/akun/konfirmasi`,
    "",
    "Jazakumullahu khairan. Semoga Allah membalas dengan keberkahan.",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

async function getSiteInfo(supabase: ReturnType<typeof createServiceClient>) {
  const { data } = await supabase.from("site_settings").select("mosque_name, payment_info").eq("id", 1).maybeSingle();
  return { mosqueName: data?.mosque_name ?? "Masjid Baitul Fadli", paymentInfo: data?.payment_info ?? "" };
}

async function handleBlocked(supabase: ReturnType<typeof createServiceClient>, userId: string) {
  // User memblokir bot: hapus tautan agar tidak dicoba terus.
  await supabase.from("telegram_links").delete().eq("user_id", userId);
}

export type ReminderRunResult = {
  generated: number;
  candidates: number;
  sent: number;
  failed: number;
  skipped: number;
  sendingWindow: boolean;
  weeklyDraftId: string | null;
  /** true bila program infaq rutin belum dimulai (komitmen & pengingat belum dibuat). */
  beforeStart: boolean;
};

/**
 * Proses harian: (1) buat komitmen periode yang jatuh tempo, (2) kirim reminder
 * Telegram. Aman dipanggil berulang (idempoten lewat claim_reminder).
 */
export async function runDailyReminders(opts: { force?: boolean } = {}): Promise<ReminderRunResult> {
  const supabase = createServiceClient();
  const result: ReminderRunResult = {
    generated: 0,
    candidates: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    sendingWindow: true,
    weeklyDraftId: null,
    beforeStart: false,
  };

  // Sebelum tanggal mulai program: jangan buat komitmen/pengingat (laporan pekanan tetap berjalan).
  result.beforeStart = !programStarted(jakartaToday(), process.env.DONATION_START_DATE || undefined);
  if (!result.beforeStart) {
    const { data: generated, error: genError } = await supabase.rpc("generate_donation_periods", {});
    if (genError) throw new Error(`generate_donation_periods: ${genError.message}`);
    result.generated = generated ?? 0;
  }

  // Draf laporan pekan lalu (Jumat–Kamis) dibuat otomatis; admin tinggal memeriksa & mempublikasikan.
  const { data: draftId, error: draftError } = await supabase.rpc("create_weekly_report_draft", {});
  if (draftError) console.error("create_weekly_report_draft", draftError.message);
  result.weeklyDraftId = draftId ?? null;
  if (draftId) await notifyAdminsWeeklyDraft(supabase, draftId);

  if (result.beforeStart) {
    result.sendingWindow = false;
    return result;
  }

  // Jangan kirim pesan di luar jam wajar (06.00–21.00 WIB).
  const hour = jakartaHour();
  if (!opts.force && (hour < 6 || hour >= 21)) {
    result.sendingWindow = false;
    return result;
  }
  if (!serverEnv.telegramConfigured()) {
    result.sendingWindow = false;
    return result;
  }

  const { data: candidates, error } = await supabase.rpc("get_reminder_candidates", {});
  if (error) throw new Error(`get_reminder_candidates: ${error.message}`);
  result.candidates = candidates?.length ?? 0;
  if (!candidates?.length) return result;

  const site = await getSiteInfo(supabase);
  const startedAt = Date.now();

  for (const c of candidates) {
    if (Date.now() - startedAt > 50_000) break; // sisakan waktu sebelum batas fungsi
    const { data: logId } = await supabase.rpc("claim_reminder", {
      p_period_id: c.period_id,
      p_user_id: c.user_id,
      p_kind: c.kind,
    });
    if (!logId) {
      result.skipped++;
      continue;
    }
    const send = await sendTelegramMessage(
      c.chat_id,
      reminderMessage({
        fullName: c.full_name,
        amount: c.amount,
        periodKey: c.period_key,
        dueDate: c.due_date,
        mosqueName: site.mosqueName,
        paymentInfo: site.paymentInfo,
        kind: c.kind as Kind,
      }),
      { buttonText: "Konfirmasi Transfer", buttonUrl: `${publicEnv.siteUrl}/akun/konfirmasi` },
    );
    if (send.ok) {
      result.sent++;
      await supabase.rpc("finish_reminder", { p_log_id: logId, p_status: "sent" });
    } else {
      result.failed++;
      await supabase.rpc("finish_reminder", { p_log_id: logId, p_status: "failed", p_error: send.error });
      if (send.blocked) await handleBlocked(supabase, c.user_id);
    }
    await new Promise((r) => setTimeout(r, 60)); // < 30 pesan/detik (batas Telegram)
  }
  return result;
}

async function notifyAdminsWeeklyDraft(supabase: ReturnType<typeof createServiceClient>, reportId: string) {
  if (!serverEnv.telegramConfigured()) return;
  try {
    const { data: report } = await supabase.from("financial_reports").select("title").eq("id", reportId).maybeSingle();
    const { data: admins } = await supabase.from("telegram_links").select("chat_id, profiles!inner(role)").eq("profiles.role", "admin");
    const url = `${publicEnv.siteUrl}/admin/laporan/${reportId}`;
    for (const a of admins ?? []) {
      await sendTelegramMessage(
        a.chat_id,
        `📊 <b>${escapeHtml(report?.title ?? "Draf laporan pekanan")}</b> sudah dibuat otomatis.\n\nSilakan periksa angkanya, lalu tekan <b>Publikasikan</b> agar jamaah dapat melihatnya.`,
        { buttonText: "Periksa & Publikasikan", buttonUrl: url },
      );
    }
  } catch (e) {
    console.error("notifyAdminsWeeklyDraft", e);
  }
}

/** Reminder manual dari admin untuk satu komitmen. */
export async function sendManualReminder(periodId: string, adminId: string): Promise<{ ok: boolean; message: string }> {
  if (!serverEnv.telegramConfigured()) return { ok: false, message: "Bot Telegram belum dikonfigurasi." };
  const supabase = createServiceClient();
  const { data: period } = await supabase
    .from("donation_periods")
    .select("id, user_id, amount, period_key, due_date, status, profiles!donation_periods_user_id_fkey(full_name)")
    .eq("id", periodId)
    .maybeSingle();
  if (!period) return { ok: false, message: "Komitmen tidak ditemukan." };
  if (period.status === "paid") return { ok: false, message: "Komitmen ini sudah lunas." };

  const { data: link } = await supabase.from("telegram_links").select("chat_id").eq("user_id", period.user_id).maybeSingle();
  if (!link) return { ok: false, message: "Penyumbang belum menghubungkan Telegram." };

  const sixHoursAgo = new Date(Date.now() - 6 * 3600_000).toISOString();
  const { count } = await supabase
    .from("reminder_logs")
    .select("id", { count: "exact", head: true })
    .eq("period_id", periodId)
    .eq("kind", "manual")
    .eq("status", "sent")
    .gte("created_at", sixHoursAgo);
  if ((count ?? 0) > 0) return { ok: false, message: "Pengingat untuk komitmen ini sudah dikirim dalam 6 jam terakhir." };

  const site = await getSiteInfo(supabase);
  const send = await sendTelegramMessage(
    link.chat_id,
    reminderMessage({
      fullName: period.profiles?.full_name ?? "",
      amount: period.amount,
      periodKey: period.period_key,
      dueDate: period.due_date,
      mosqueName: site.mosqueName,
      paymentInfo: site.paymentInfo,
      kind: "manual",
    }),
    { buttonText: "Konfirmasi Transfer", buttonUrl: `${publicEnv.siteUrl}/akun/konfirmasi` },
  );
  await supabase.from("reminder_logs").insert({
    period_id: periodId,
    user_id: period.user_id,
    kind: "manual",
    status: send.ok ? "sent" : "failed",
    error: send.ok ? null : send.error.slice(0, 500),
    sent_by: adminId,
  });
  if (!send.ok && send.blocked) await handleBlocked(supabase, period.user_id);
  return send.ok
    ? { ok: true, message: "Pengingat berhasil dikirim via Telegram." }
    : { ok: false, message: `Gagal mengirim: ${send.error}` };
}

/** Beri tahu admin (yang menautkan Telegram) bahwa ada konfirmasi pembayaran baru. */
export async function notifyAdminsPaymentConfirmed(periodId: string) {
  if (!serverEnv.telegramConfigured()) return;
  try {
    const supabase = createServiceClient();
    const { data: period } = await supabase
      .from("donation_periods")
      .select("amount, paid_amount, paid_account, period_key, profiles!donation_periods_user_id_fkey(full_name)")
      .eq("id", periodId)
      .maybeSingle();
    if (!period) return;
    const { data: admins } = await supabase
      .from("telegram_links")
      .select("chat_id, profiles!inner(role)")
      .eq("profiles.role", "admin");
    const text = [
      "🔔 <b>Konfirmasi pembayaran baru</b>",
      `Penyumbang: ${escapeHtml(period.profiles?.full_name ?? "-")}`,
      `Periode: ${escapeHtml(formatPeriodKey(period.period_key))}`,
      `Nominal komitmen: ${escapeHtml(formatRupiah(period.amount))}`,
      period.paid_amount != null
        ? `Dikonfirmasi penyumbang: <b>${escapeHtml(formatRupiah(period.paid_amount))}</b> (${period.paid_account === "cash" ? "tunai" : "transfer BSI"})`
        : null,
      "",
      "Silakan cek rekening masjid lalu verifikasi di dashboard admin.",
    ].filter((l) => l !== null).join("\n");
    for (const a of admins ?? []) {
      await sendTelegramMessage(a.chat_id, text, {
        buttonText: "Buka Verifikasi",
        buttonUrl: `${publicEnv.siteUrl}/admin/pembayaran`,
      });
    }
  } catch (e) {
    console.error("notifyAdminsPaymentConfirmed", e);
  }
}

/** Ucapan terima kasih ke penyumbang setelah pembayaran diverifikasi. */
export async function notifyDonorPaymentVerified(periodId: string) {
  if (!serverEnv.telegramConfigured()) return;
  try {
    const supabase = createServiceClient();
    const { data: period } = await supabase
      .from("donation_periods")
      .select("user_id, amount, paid_amount, period_key, profiles!donation_periods_user_id_fkey(full_name)")
      .eq("id", periodId)
      .maybeSingle();
    if (!period) return;
    const { data: link } = await supabase.from("telegram_links").select("chat_id").eq("user_id", period.user_id).maybeSingle();
    if (!link) return;
    const site = await getSiteInfo(supabase);
    await sendTelegramMessage(
      link.chat_id,
      [
        `✅ Pembayaran infaq Anda telah <b>diverifikasi</b>.`,
        "",
        `• Periode: <b>${escapeHtml(formatPeriodKey(period.period_key))}</b>`,
        `• Nominal: <b>${escapeHtml(formatRupiah(period.paid_amount ?? period.amount))}</b>`,
        "",
        `Jazakumullahu khairan, ${escapeHtml(period.profiles?.full_name ?? "Bapak/Ibu")}. Semoga menjadi amal jariyah yang terus mengalir pahalanya. — ${escapeHtml(site.mosqueName)}`,
      ].join("\n"),
    );
  } catch (e) {
    console.error("notifyDonorPaymentVerified", e);
  }
}

/** Beri tahu admin bahwa ada infaq sukarela baru yang menunggu verifikasi. */
export async function notifyAdminsVoluntary(donationId: string) {
  if (!serverEnv.telegramConfigured()) return;
  try {
    const supabase = createServiceClient();
    const { data: d } = await supabase
      .from("voluntary_donations")
      .select("amount, account_id, categories(name), profiles!voluntary_donations_user_id_fkey(full_name)")
      .eq("id", donationId)
      .maybeSingle();
    if (!d) return;
    const { data: admins } = await supabase.from("telegram_links").select("chat_id, profiles!inner(role)").eq("profiles.role", "admin");
    const text = [
      "🔔 <b>Infaq sukarela baru</b>",
      `Penyumbang: ${escapeHtml(d.profiles?.full_name ?? "-")}`,
      `Jenis: ${escapeHtml(d.categories?.name ?? "-")}`,
      `Nominal: <b>${escapeHtml(formatRupiah(d.amount))}</b> (${d.account_id === "cash" ? "tunai" : "transfer BSI"})`,
      "",
      "Silakan cek dana masuk lalu verifikasi di dashboard admin.",
    ].join("\n");
    for (const a of admins ?? []) {
      await sendTelegramMessage(a.chat_id, text, { buttonText: "Buka Verifikasi", buttonUrl: `${publicEnv.siteUrl}/admin/donasi-lain` });
    }
  } catch (e) {
    console.error("notifyAdminsVoluntary", e);
  }
}

/** Ucapan terima kasih ke penyumbang setelah infaq sukarela diverifikasi. */
export async function notifyDonorVoluntaryVerified(donationId: string) {
  if (!serverEnv.telegramConfigured()) return;
  try {
    const supabase = createServiceClient();
    const { data: d } = await supabase
      .from("voluntary_donations")
      .select("user_id, amount, categories(name), profiles!voluntary_donations_user_id_fkey(full_name)")
      .eq("id", donationId)
      .maybeSingle();
    if (!d) return;
    const { data: link } = await supabase.from("telegram_links").select("chat_id").eq("user_id", d.user_id).maybeSingle();
    if (!link) return;
    const site = await getSiteInfo(supabase);
    await sendTelegramMessage(
      link.chat_id,
      [
        `✅ ${escapeHtml(d.categories?.name ?? "Infaq")} Anda telah <b>diverifikasi</b>.`,
        "",
        `• Nominal: <b>${escapeHtml(formatRupiah(d.amount))}</b>`,
        "",
        `Jazakumullahu khairan, ${escapeHtml(d.profiles?.full_name ?? "Bapak/Ibu")}. Semoga Allah menerima dan melipatgandakan pahalanya. — ${escapeHtml(site.mosqueName)}`,
      ].join("\n"),
    );
  } catch (e) {
    console.error("notifyDonorVoluntaryVerified", e);
  }
}

/** Notifikasi singkat acara/informasi baru ke semua akun yang menautkan Telegram. */
export async function notifyEventPublished(eventId: string) {
  if (!serverEnv.telegramConfigured()) return;
  try {
    const supabase = createServiceClient();
    const { data: e } = await supabase
      .from("events")
      .select("*")
      .eq("id", eventId)
      .maybeSingle();
    if (!e || !e.is_published) return;
    const { data: links } = await supabase.from("telegram_links").select("user_id, chat_id");
    if (!links?.length) return;
    const time = eventTimeLabel(e);
    const rutin = isRecurring(e);
    const next = rutin ? nextOccurrence(e, jakartaToday()) : null;
    const text = [
      rutin ? "📢 <b>Agenda rutin</b>" : e.event_date ? "📢 <b>Acara baru</b>" : "📢 <b>Informasi baru</b>",
      `<b>${escapeHtml(e.title)}</b>`,
      rutin ? `🔁 ${escapeHtml(recurrenceLabel(e))}${time ? `, ${escapeHtml(time)}` : ""}` : null,
      rutin && next ? `📅 Berikutnya: ${escapeHtml(formatDate(next, { weekday: true }))}` : null,
      !rutin && e.event_date ? `📅 ${escapeHtml(formatDate(e.event_date, { weekday: true }))}${time ? `, ${escapeHtml(time)}` : ""}` : !rutin && time ? `🕒 ${escapeHtml(time)}` : null,
      e.location ? `📍 ${escapeHtml(e.location)}` : null,
    ].filter((l) => l !== null).join("\n");
    const url = `${publicEnv.siteUrl}/acara/${e.id}`;
    const startedAt = Date.now();
    for (const l of links) {
      if (Date.now() - startedAt > 50_000) break;
      const r = await sendTelegramMessage(l.chat_id, text, { buttonText: "Lihat Detail", buttonUrl: url });
      if (!r.ok && r.blocked) await handleBlocked(supabase, l.user_id);
      await new Promise((res) => setTimeout(res, 60));
    }
  } catch (err) {
    console.error("notifyEventPublished", err);
  }
}

/** Beri tahu admin: penyumbang menyetor di luar jadwal (di muka / tanggal tidak sesuai komitmen). */
export async function notifyAdminsOffSchedule(periodIds: string[]) {
  if (!serverEnv.telegramConfigured() || !periodIds.length) return;
  try {
    const supabase = createServiceClient();
    const { data: rows } = await supabase
      .from("donation_periods")
      .select("period_key, due_date, paid_amount, paid_account, paid_on, profiles!donation_periods_user_id_fkey(full_name)")
      .in("id", periodIds)
      .order("due_date");
    if (!rows?.length) return;
    const total = rows.reduce((s, r) => s + Number(r.paid_amount ?? 0), 0);
    const first = rows[0];
    const text = [
      "🔔 <b>Setoran di luar jadwal</b>",
      `Penyumbang: ${escapeHtml(first.profiles?.full_name ?? "-")}`,
      `Periode: ${escapeHtml(rows.map((r) => formatPeriodKey(r.period_key)).join(", "))}`,
      `Total: <b>${escapeHtml(formatRupiah(total))}</b> (${first.paid_account === "cash" ? "tunai" : "transfer BSI"})`,
      first.paid_on ? `Tanggal setor: ${escapeHtml(formatDate(first.paid_on))}` : null,
      "",
      "Silakan cek dana masuk lalu verifikasi di dashboard admin.",
    ].filter((l) => l !== null).join("\n");
    const { data: admins } = await supabase.from("telegram_links").select("chat_id, profiles!inner(role)").eq("profiles.role", "admin");
    for (const a of admins ?? []) {
      await sendTelegramMessage(a.chat_id, text, { buttonText: "Buka Verifikasi", buttonUrl: `${publicEnv.siteUrl}/admin/pembayaran` });
    }
  } catch (e) {
    console.error("notifyAdminsOffSchedule", e);
  }
}
