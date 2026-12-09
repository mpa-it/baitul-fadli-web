import { describe, expect, it } from "vitest";
import { subscriptionSchema, transactionSchema, confirmPaymentSchema, openingBalanceSchema, registerSchema, eventSchema } from "../src/lib/validation";
import { nextDueDate } from "../src/lib/schedule";
import { programStarted } from "../src/lib/donation-info";
import { formatPeriodKey, formatRupiah } from "../src/lib/format";
import { parsePopupSettings, POPUP_DEFAULTS, safePopupUrl } from "../src/lib/popup-settings";

describe("subscriptionSchema", () => {
  it("menerima donasi bulanan tanpa field hari (field tidak dikirim)", () => {
    const r = subscriptionSchema.safeParse({ amount: "100.000", frequency: "monthly", day_of_month: "26" });
    expect(r.success).toBe(true);
    expect(r.data).toEqual({ amount: 100000, frequency: "monthly", day_of_month: 26, day_of_week: null });
  });
  it("mewajibkan hari untuk mingguan", () => {
    const r = subscriptionSchema.safeParse({ amount: "50000", frequency: "weekly" });
    expect(r.success).toBe(false);
  });
  it("menolak nominal di bawah Rp1.000 dan tanggal > 28", () => {
    expect(subscriptionSchema.safeParse({ amount: "500", frequency: "monthly", day_of_month: "5" }).success).toBe(false);
    expect(subscriptionSchema.safeParse({ amount: "5000", frequency: "monthly", day_of_month: "31" }).success).toBe(false);
  });
});

describe("transactionSchema", () => {
  const base = {
    type: "income",
    category_id: "6f1e7a52-1c1a-4b7e-9a37-3f0b7d1f2a11",
    amount: "1.500.000",
    transaction_date: "2026-10-15",
    description: "Infaq Jumat",
    account_id: "cash",
  };
  it("parse nominal berformat ribuan", () => {
    const r = transactionSchema.safeParse(base);
    expect(r.success && r.data.amount).toBe(1500000);
    expect(r.success && r.data.proof_path).toBe(null);
  });
  it("menolak path file berbahaya", () => {
    expect(transactionSchema.safeParse({ ...base, proof_path: "../../etc/passwd" }).success).toBe(false);
  });
  it("wajib memilih sumber dana yang dikenal (cash / bsi)", () => {
    expect(transactionSchema.safeParse({ ...base, account_id: "bsi" }).success).toBe(true);
    expect(transactionSchema.safeParse({ ...base, account_id: "paypal" }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...base, account_id: undefined }).success).toBe(false);
  });
});

describe("confirmPaymentSchema", () => {
  const base = { period_id: "6f1e7a52-1c1a-4b7e-9a37-3f0b7d1f2a11", account: "bsi" };
  it("menerima nominal berformat ribuan (lebih/kurang dari tagihan)", () => {
    const r = confirmPaymentSchema.safeParse({ ...base, amount: "150.000" });
    expect(r.success && r.data.amount).toBe(150000);
  });
  it("menolak nominal di bawah Rp1.000 dan cara bayar asing", () => {
    expect(confirmPaymentSchema.safeParse({ ...base, amount: "500" }).success).toBe(false);
    expect(confirmPaymentSchema.safeParse({ ...base, amount: "50000", account: "paypal" }).success).toBe(false);
  });
});

describe("registerSchema", () => {
  it("pendaftaran tanpa email: cukup nama, nomor HP, kata sandi", () => {
    const r = registerSchema.safeParse({
      full_name: " Ahmad ", phone: "+62 812-3456-7890", password: "rahasia123", password_confirm: "rahasia123",
    });
    expect(r.success && r.data.phone).toBe("081234567890");
  });
});

describe("eventSchema", () => {
  it("jam kosong menjadi null & checkbox dibaca", () => {
    const r = eventSchema.safeParse({ title: "Kajian", event_date: "2026-12-01", start_time: "", is_published: "on" });
    expect(r.success && r.data.start_time).toBe(null);
    expect(r.success && r.data.is_published).toBe(true);
  });
});

describe("nextDueDate (konsisten dengan SQL cycle_due_date)", () => {
  it("bulanan: hari ini jika tanggal sama, bulan depan jika lewat", () => {
    expect(nextDueDate({ frequency: "monthly", day_of_week: null, day_of_month: 26 }, "2026-11-26")).toBe("2026-11-26");
    expect(nextDueDate({ frequency: "monthly", day_of_week: null, day_of_month: 5 }, "2026-11-26")).toBe("2026-12-05");
    expect(nextDueDate({ frequency: "monthly", day_of_week: null, day_of_month: 5 }, "2026-12-26")).toBe("2027-01-05");
  });
  it("mingguan: hari ISO (1=Senin, 5=Jumat)", () => {
    // 2026-11-26 = Kamis
    expect(nextDueDate({ frequency: "weekly", day_of_week: 5, day_of_month: null }, "2026-11-26")).toBe("2026-11-27");
    expect(nextDueDate({ frequency: "weekly", day_of_week: 4, day_of_month: null }, "2026-11-26")).toBe("2026-11-26");
    expect(nextDueDate({ frequency: "weekly", day_of_week: 1, day_of_month: null }, "2026-11-26")).toBe("2026-11-30");
  });
});

describe("formatPeriodKey", () => {
  it("label periode", () => {
    expect(formatPeriodKey("2026-11")).toBe("November 2026");
    expect(formatPeriodKey("2026-W48")).toBe("Pekan ke-48 tahun 2026");
  });
});

import { identifierSchema, normalizePhone } from "../src/lib/validation";

describe("login dengan nomor HP", () => {
  it("normalisasi format nomor Indonesia", () => {
    expect(normalizePhone("+62 812-3456-7890")).toBe("081234567890");
    expect(normalizePhone("6281234567890")).toBe("081234567890");
    expect(normalizePhone("0812 3456 7890")).toBe("081234567890");
  });
  it("membedakan email dan nomor HP", () => {
    expect(identifierSchema.parse("Ahmad@Contoh.test")).toEqual({ kind: "email", value: "ahmad@contoh.test" });
    expect(identifierSchema.parse("+62 812 3456 7890")).toEqual({ kind: "phone", value: "081234567890" });
    expect(identifierSchema.safeParse("12345").success).toBe(false);
  });
});

import { lastCompletedWeek } from "../src/lib/schedule";
import { weekReportTitle } from "../src/lib/format";

describe("laporan pekanan Jumat–Kamis (konsisten dengan SQL)", () => {
  it("menghitung pekan terakhir yang selesai", () => {
    expect(lastCompletedWeek("2026-11-26")).toEqual({ start: "2026-11-13", end: "2026-11-19" }); // Kamis
    expect(lastCompletedWeek("2026-11-27")).toEqual({ start: "2026-11-20", end: "2026-11-26" }); // Jumat
    expect(lastCompletedWeek("2026-12-03")).toEqual({ start: "2026-11-20", end: "2026-11-26" });
    expect(lastCompletedWeek("2026-12-04")).toEqual({ start: "2026-11-27", end: "2026-12-03" });
  });
  it("judul laporan pekan", () => {
    expect(weekReportTitle("2026-11-20", "2026-11-26")).toBe("Laporan Pekan 20–26 November 2026");
    expect(weekReportTitle("2026-11-27", "2026-12-03")).toBe("Laporan Pekan 27 November – 3 Desember 2026");
  });
});

import { displayEmail, isSyntheticEmail, syntheticEmailForPhone } from "../src/lib/synthetic-email";

describe("email internal dari nomor HP", () => {
  it("dibuat dari nomor HP dan dikenali sebagai internal", () => {
    const e = syntheticEmailForPhone("081234567890");
    expect(e).toBe("donatur.081234567890@masjidbaitulfadli.or.id");
    expect(isSyntheticEmail(e)).toBe(true);
    expect(displayEmail(e)).toBe(null);
    expect(displayEmail("pengurus@gmail.com")).toBe("pengurus@gmail.com");
  });
});

describe("programStarted", () => {
  it("tagihan dibuat mulai tanggal mulai penagihan (saat ini dihidupkan untuk uji coba)", () => {
    expect(programStarted("2026-10-31")).toBe(false);
    expect(programStarted("2026-11-30")).toBe(true);
    expect(programStarted("2027-01-15")).toBe(true);
  });
  it("dapat ditahan sampai 1 Desember 2026", () => {
    expect(programStarted("2026-11-30", "2026-12-01")).toBe(false);
    expect(programStarted("2026-12-01", "2026-12-01")).toBe(true);
  });
  it("tanggal mulai dapat diganti (mis. untuk uji)", () => {
    expect(programStarted("2026-11-30", "2000-01-01")).toBe(true);
  });
});

describe("openingBalanceSchema", () => {
  it("menerima saldo awal negatif berformat ribuan", () => {
    const r = openingBalanceSchema.safeParse({ account: "cash", amount: "-4.230.950" });
    expect(r.success && r.data.amount).toBe(-4230950);
  });
  it("menerima nol & positif, menolak di luar batas", () => {
    expect(openingBalanceSchema.safeParse({ account: "bsi", amount: "5.000.000" }).data?.amount).toBe(5000000);
    expect(openingBalanceSchema.safeParse({ account: "bsi", amount: "" }).data?.amount).toBe(0);
    expect(openingBalanceSchema.safeParse({ account: "bsi", amount: "-999999999999" }).success).toBe(false);
  });
});

describe("formatRupiah", () => {
  it("angka negatif memakai tanda minus Unicode agar tidak terpecah baris", () => {
    const x = formatRupiah(-6436900);
    expect(x.startsWith("−")).toBe(true);
    expect(x.replace(/\s/g, " ")).toContain("Rp 6.436.900");
    expect(formatRupiah(1500000).replace(/\s/g, " ")).toBe("Rp 1.500.000");
  });
});

import { nextOccurrence, previousOccurrence, upcomingOccurrences, recurrenceLabel, toEventItem } from "../src/lib/recurrence";

describe("agenda rutin (pengulangan)", () => {
  const weekly = { recurrence: "weekly", recur_day: 2, event_date: "2026-12-01", recurrence_end: null }; // Selasa
  it("mingguan: hari yang sama bila cocok, lalu Selasa berikutnya", () => {
    expect(nextOccurrence(weekly, "2026-12-08")).toBe("2026-12-08");
    expect(nextOccurrence(weekly, "2026-12-09")).toBe("2026-12-15");
    expect(upcomingOccurrences(weekly, "2026-12-09", 3)).toEqual(["2026-12-15", "2026-12-22", "2026-12-29"]);
  });
  it("tidak sebelum tanggal mulai dan berhenti setelah tanggal berakhir", () => {
    const r = { ...weekly, event_date: "2027-01-05", recurrence_end: "2027-01-19" };
    expect(nextOccurrence(r, "2026-12-08")).toBe("2027-01-05");
    expect(upcomingOccurrences(r, "2026-12-08", 10)).toEqual(["2027-01-05", "2027-01-12", "2027-01-19"]);
    expect(nextOccurrence(r, "2027-01-20")).toBeNull();
    expect(previousOccurrence(r, "2027-02-01")).toBe("2027-01-19");
  });
  it("harian dan bulanan (tanggal 31 dipangkas ke akhir bulan)", () => {
    expect(nextOccurrence({ recurrence: "daily", recur_day: null, event_date: "2026-12-01", recurrence_end: null }, "2026-12-08")).toBe("2026-12-08");
    const m = { recurrence: "monthly", recur_day: 31, event_date: "2026-01-01", recurrence_end: null };
    expect(nextOccurrence(m, "2026-02-01")).toBe("2026-02-28");
    expect(nextOccurrence(m, "2026-02-29")).toBe("2026-03-31");
    expect(nextOccurrence({ ...m, recur_day: 10 }, "2026-12-11")).toBe("2027-01-10");
  });
  it("agenda sekali tidak berubah; rutin yang berakhir ditandai", () => {
    const once = { recurrence: "none", recur_day: null, event_date: "2026-12-10", recurrence_end: null };
    expect(toEventItem(once, "2026-12-08")).toMatchObject({ event_date: "2026-12-10", ended: false });
    const ended = { ...weekly, recurrence_end: "2026-12-10" };
    expect(toEventItem(ended, "2026-12-20")).toMatchObject({ event_date: "2026-12-08", ended: true });
    expect(toEventItem(weekly, "2026-12-09")).toMatchObject({ event_date: "2026-12-15", start_date: "2026-12-01", ended: false });
    expect(recurrenceLabel(weekly)).toBe("Setiap Selasa");
  });
  it("eventSchema: validasi agenda rutin", () => {
    const base = { title: "Tahsin Al-Qur'an", event_date: "2026-12-01", recurrence: "weekly", recur_day: "2", recurrence_end: "" };
    expect(eventSchema.safeParse(base).success).toBe(true);
    expect(eventSchema.safeParse({ ...base, recur_day: "" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...base, event_date: "" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...base, recurrence_end: "2026-11-01" }).success).toBe(false);
    const daily = eventSchema.safeParse({ ...base, recurrence: "daily", recur_day: "3" });
    expect(daily.success && daily.data.recur_day).toBeNull();
    const once = eventSchema.safeParse({ title: "Rapat", event_date: "2026-12-10", recurrence_end: "2027-01-01" });
    expect(once.success && once.data.recurrence).toBe("none");
    expect(once.success && once.data.recurrence_end).toBeNull();
  });
});

describe("popup settings", () => {
  it("memakai bawaan untuk data kosong/rusak", () => {
    expect(parsePopupSettings({})).toEqual(POPUP_DEFAULTS);
    expect(parsePopupSettings(null)).toEqual(POPUP_DEFAULTS);
    expect(parsePopupSettings([1, 2])).toEqual(POPUP_DEFAULTS);
    expect(parsePopupSettings({ enabled: "ya", title: 5 })).toEqual(POPUP_DEFAULTS);
  });
  it("membaca nilai yang valid", () => {
    const p = parsePopupSettings({ enabled: false, show_address: false, title: "Halo", close_label: "  " });
    expect(p.enabled).toBe(false);
    expect(p.show_address).toBe(false);
    expect(p.title).toBe("Halo");
    expect(p.close_label).toBe("Lanjutkan");
  });
  it("hanya mengizinkan tautan internal atau https", () => {
    expect(safePopupUrl("/infaq")).toBe("/infaq");
    expect(safePopupUrl("https://contoh.id/x")).toBe("https://contoh.id/x");
    expect(safePopupUrl("javascript:alert(1)")).toBeNull();
    expect(safePopupUrl("//evil.com")).toBeNull();
    expect(safePopupUrl("http://contoh.id")).toBeNull();
  });
});
