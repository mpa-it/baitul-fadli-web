import { z } from "zod";
import { ACCOUNT_IDS } from "@/lib/accounts";

const emptyToNull = (v: unknown) => (v === undefined || (typeof v === "string" && v.trim() === "") ? null : v);

/** Samakan format nomor HP Indonesia: +62812… / 62812… / 0812-… → 0812… */
export function normalizePhone(v: string): string {
  const x = v.replace(/[^0-9+]/g, "");
  return /^\+?62/.test(x) ? `0${x.replace(/^\+?62/, "")}` : x;
}

export const phoneSchema = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((v) => /^0[0-9]{8,15}$/.test(v), "Nomor HP tidak valid. Contoh: 081234567890");

export const passwordSchema = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter.")
  .max(72, "Kata sandi maksimal 72 karakter.");

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Alamat email tidak valid."));

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(3, "Nama lengkap minimal 3 huruf.").max(120),
    phone: phoneSchema,
    password: passwordSchema,
    password_confirm: z.string(),
    // honeypot anti-bot: harus kosong
    website: z.string().max(0).optional(),
  })
  .refine((d) => d.password === d.password_confirm, {
    path: ["password_confirm"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

/** Login memakai email ATAU nomor HP. */
export const identifierSchema = z
  .string()
  .trim()
  .min(1, "Isi email atau nomor HP.")
  .max(120)
  .transform((v, ctx) => {
    if (v.includes("@")) {
      const r = emailSchema.safeParse(v);
      if (!r.success) {
        ctx.addIssue({ code: "custom", message: "Alamat email tidak valid." });
        return z.NEVER;
      }
      return { kind: "email" as const, value: r.data };
    }
    const phone = normalizePhone(v);
    if (!/^0[0-9]{8,15}$/.test(phone)) {
      ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid. Contoh: 081234567890" });
      return z.NEVER;
    }
    return { kind: "phone" as const, value: phone };
  });

export const loginSchema = z.object({
  identifier: identifierSchema,
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export const profileSchema = z.object({
  full_name: z.string().trim().min(3, "Nama lengkap minimal 3 huruf.").max(120),
  phone: phoneSchema,
});

export const newPasswordSchema = z
  .object({ password: passwordSchema, password_confirm: z.string() })
  .refine((d) => d.password === d.password_confirm, {
    path: ["password_confirm"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

const amountSchema = z.preprocess(
  (v) => (typeof v === "string" ? v.replace(/[^0-9]/g, "") : v),
  z.coerce
    .number({ message: "Nominal wajib diisi." })
    .int("Nominal harus bilangan bulat.")
    .positive("Nominal harus lebih dari 0."),
);

export const subscriptionSchema = z
  .object({
    amount: amountSchema.pipe(z.number().min(1000, "Nominal minimal Rp1.000.").max(1_000_000_000)),
    frequency: z.enum(["weekly", "monthly"], { message: "Pilih jadwal infaq." }),
    day_of_week: z.preprocess(emptyToNull, z.coerce.number().int().min(1).max(7).nullable()),
    day_of_month: z.preprocess(emptyToNull, z.coerce.number().int().min(1).max(28).nullable()),
  })
  .superRefine((d, ctx) => {
    if (d.frequency === "weekly" && !d.day_of_week)
      ctx.addIssue({ code: "custom", path: ["day_of_week"], message: "Pilih hari pengingat." });
    if (d.frequency === "monthly" && !d.day_of_month)
      ctx.addIssue({ code: "custom", path: ["day_of_month"], message: "Pilih tanggal pengingat (1–28)." });
  })
  .transform((d) => ({
    ...d,
    day_of_week: d.frequency === "weekly" ? d.day_of_week : null,
    day_of_month: d.frequency === "monthly" ? d.day_of_month : null,
  }));

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid.");
const timeSchema = z.preprocess(
  emptyToNull,
  z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Jam tidak valid.").nullable(),
);
const storagePath = z.preprocess(
  emptyToNull,
  z
    .string()
    .max(300)
    .regex(/^[a-zA-Z0-9/_\-.]+$/, "Nama file tidak valid.")
    .refine((v) => !v.includes(".."), "Nama file tidak valid.")
    .nullable(),
);

export const transactionSchema = z.object({
  type: z.enum(["income", "expense"], { message: "Pilih jenis transaksi." }),
  category_id: z.uuid("Pilih kategori."),
  amount: amountSchema.pipe(z.number().max(100_000_000_000, "Nominal terlalu besar.")),
  transaction_date: dateSchema,
  description: z.string().trim().min(3, "Keterangan minimal 3 karakter.").max(500),
  proof_path: storagePath,
  account_id: z.enum(ACCOUNT_IDS, { message: "Pilih sumber dana (Kas Tunai atau Bank BSI)." }),
});

const paidOnSchema = z.preprocess(emptyToNull, dateSchema.nullable());

export const voluntaryDonationSchema = z.object({
  paid_on: paidOnSchema,
  category_id: z.uuid("Pilih jenis infaq."),
  amount: amountSchema.pipe(z.number().min(1000, "Nominal minimal Rp1.000.").max(1_000_000_000, "Nominal terlalu besar.")),
  account: z.enum(ACCOUNT_IDS, { message: "Pilih cara pembayaran." }),
  note: z.preprocess(emptyToNull, z.string().trim().max(300, "Catatan maksimal 300 karakter.").nullable()),
});

export const voluntaryStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["awaiting_verification", "verified", "rejected"]),
  admin_note: z.preprocess(emptyToNull, z.string().trim().max(300).nullable()),
  amount: z.preprocess(emptyToNull, amountSchema.pipe(z.number().min(1000, "Nominal minimal Rp1.000.").max(1_000_000_000)).nullable()),
  account: z.preprocess(emptyToNull, z.enum(ACCOUNT_IDS).nullable()),
  category_id: z.preprocess(emptyToNull, z.uuid().nullable()),
  // true = langsung dimasukkan ke saldo saat verifikasi (default: tidak)
  post: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export const openingBalanceSchema = z.object({
  account: z.enum(ACCOUNT_IDS),
  amount: z.preprocess(
    // boleh negatif (saldo awal defisit): tanda "-" di depan dipertahankan
    (v) => (typeof v === "string" ? (v.trim().startsWith("-") ? "-" : "") + (v.replace(/[^0-9]/g, "") || "0") : v),
    z.coerce
      .number({ message: "Nominal tidak valid." })
      .int()
      .min(-100_000_000_000, "Nominal terlalu kecil.")
      .max(100_000_000_000, "Nominal terlalu besar."),
  ),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter.").max(80),
  type: z.enum(["income", "expense"]),
  sort_order: z.preprocess(emptyToNull, z.coerce.number().int().min(0).max(999).nullable()),
});

export const reportSchema = z
  .object({
    title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(150),
    period_start: dateSchema,
    period_end: dateSchema,
    notes: z.string().trim().max(3000).default(""),
  })
  .refine((d) => d.period_end >= d.period_start, {
    path: ["period_end"],
    message: "Tanggal akhir harus setelah tanggal awal.",
  });

export const eventSchema = z
  .object({
    title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(150),
    description: z.string().trim().max(5000).default(""),
    event_date: z.preprocess(emptyToNull, dateSchema.nullable()),
    start_time: timeSchema,
    end_time: timeSchema,
    location: z.string().trim().max(200).default(""),
    category: z.string().trim().max(60).default(""),
    time_text: z.string().trim().max(120).default(""),
    recurrence: z.enum(["none", "daily", "weekly", "monthly"]).default("none"),
    recur_day: z.preprocess(emptyToNull, z.coerce.number().int().min(1).max(31).nullable()),
    recurrence_end: z.preprocess(emptyToNull, dateSchema.nullable()),
    image_path: storagePath,
    is_published: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  })
  .refine((d) => d.recurrence === "none" || !!d.event_date, {
    path: ["event_date"],
    message: "Tanggal mulai wajib diisi untuk agenda rutin.",
  })
  .refine((d) => d.recurrence !== "weekly" || (d.recur_day != null && d.recur_day >= 1 && d.recur_day <= 7), {
    path: ["recur_day"],
    message: "Pilih hari pelaksanaan.",
  })
  .refine((d) => d.recurrence !== "monthly" || d.recur_day != null, {
    path: ["recur_day"],
    message: "Isi tanggal pelaksanaan tiap bulan (1–31).",
  })
  .refine((d) => d.recurrence === "none" || !d.recurrence_end || !d.event_date || d.recurrence_end >= d.event_date, {
    path: ["recurrence_end"],
    message: "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
  })
  .transform((d) => ({
    ...d,
    // Bersihkan field yang tidak relevan agar lolos constraint database
    recur_day: d.recurrence === "weekly" || d.recurrence === "monthly" ? d.recur_day : null,
    recurrence_end: d.recurrence === "none" ? null : d.recurrence_end,
  }))
  .refine((d) => !d.start_time || !d.end_time || d.end_time >= d.start_time, {
    path: ["end_time"],
    message: "Jam selesai harus setelah jam mulai.",
  })
  .refine((d) => d.event_date || (!d.start_time && !d.end_time), {
    path: ["start_time"],
    message: "Jam hanya bisa diisi bila tanggal diisi. Gunakan Keterangan Waktu untuk informasi tanpa tanggal.",
  });

export const programSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(120),
  description: z.string().trim().max(3000).default(""),
  target_amount: z.preprocess(
    (v) => (typeof v === "string" ? (v.replace(/[^0-9]/g, "") || null) : v),
    z.coerce.number().int().positive().nullable(),
  ),
  is_active: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  sort_order: z.preprocess(emptyToNull, z.coerce.number().int().min(0).max(999).nullable()),
});

export const settingsSchema = z.object({
  mosque_name: z.string().trim().min(3).max(120),
  tagline: z.string().trim().max(200).default(""),
  profile_content: z.string().trim().max(20000, "Artikel profil maksimal 20.000 karakter.").default(""),
  address: z.string().trim().max(500).default(""),
  phone: z.string().trim().max(30).default(""),
  whatsapp: z.string().trim().max(30).default(""),
  email: z.union([z.literal(""), emailSchema]).default(""),
  maps_url: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" || v.startsWith("https://"), "Link harus diawali https://")
    .default(""),
  payment_info: z.string().trim().max(2000).default(""),
  service_hours: z.string().trim().max(200).default(""),
});

export const periodStatusSchema = z.object({
  period_id: z.uuid(),
  status: z.enum(["pending", "awaiting_verification", "paid", "unpaid"]),
  admin_note: z.preprocess(emptyToNull, z.string().trim().max(300).nullable()),
  record_income: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  // nominal & akun akhir (opsional; default mengikuti konfirmasi penyumbang)
  amount: z.preprocess(emptyToNull, amountSchema.pipe(z.number().min(1000, "Nominal minimal Rp1.000.").max(1_000_000_000)).nullable()),
  account: z.preprocess(emptyToNull, z.enum(ACCOUNT_IDS).nullable()),
});

export const offSchedulePaymentSchema = z.object({
  periods: z.preprocess((v) => Number(v), z.number().int().min(1, "Pilih jumlah periode.").max(12, "Maksimal 12 periode.")),
  account: z.enum(ACCOUNT_IDS, { message: "Pilih cara pembayaran." }),
  paid_on: paidOnSchema,
  note: z.preprocess(emptyToNull, z.string().trim().max(300, "Catatan maksimal 300 karakter.").nullable()),
});

export const confirmPaymentSchema = z.object({
  period_id: z.uuid(),
  paid_on: paidOnSchema,
  amount: amountSchema.pipe(z.number().min(1000, "Nominal minimal Rp1.000.").max(1_000_000_000, "Nominal terlalu besar.")),
  account: z.enum(ACCOUNT_IDS, { message: "Pilih cara pembayaran." }),
  note: z.preprocess(emptyToNull, z.string().trim().max(300, "Catatan maksimal 300 karakter.").nullable()),
});

const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());
const popupUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^\/(?!\/)/.test(v) || /^https:\/\//i.test(v), "Tautan harus diawali / (halaman internal) atau https://")
  .default("");

export const popupSettingsSchema = z
  .object({
    hero_image_path: storagePath,
    layout: z.enum(["standard", "poster"]).default("standard"),
    enabled: checkbox,
    auto_open: checkbox,
    show_photo: checkbox,
    show_name: checkbox,
    show_tagline: checkbox,
    show_summary: checkbox,
    show_address: checkbox,
    show_extra: checkbox,
    show_cta: checkbox,
    show_guide: checkbox,
    title: z.string().trim().max(120, "Judul maksimal 120 karakter.").default(""),
    description: z.string().trim().max(600, "Deskripsi maksimal 600 karakter.").default(""),
    extra_text: z.string().trim().max(600, "Info tambahan maksimal 600 karakter.").default(""),
    cta_label: z.string().trim().max(40, "Teks tombol maksimal 40 karakter.").default(""),
    cta_url: popupUrl,
    close_label: z.string().trim().max(40, "Teks tombol tutup maksimal 40 karakter.").default("Lanjutkan"),
  })
  .refine((d) => !d.show_cta || (d.cta_label !== "" && d.cta_url !== ""), {
    message: "Isi teks dan tautan tombol aksi, atau nonaktifkan tombol aksi.",
    path: ["cta_label"],
  });

export const donorTransactionSchema = z.object({
  user_id: z.uuid("Pilih donatur."),
  category_id: z.uuid("Pilih kategori pemasukan."),
  amount: amountSchema.pipe(z.number().min(1000, "Nominal minimal Rp1.000.").max(1_000_000_000, "Nominal terlalu besar.")),
  account: z.enum(["cash", "bsi"], { error: "Pilih akun sumber dana." }),
  paid_on: z.iso.date("Tanggal tidak valid."),
  sender_name: z.preprocess(emptyToNull, z.string().trim().max(120, "Nama pengirim maksimal 120 karakter.").nullable()),
  note: z.preprocess(emptyToNull, z.string().trim().max(300, "Catatan maksimal 300 karakter.").nullable()),
  post: checkbox,
});

export const incomeFilterSchema = z.object({
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
  category: z.uuid().optional(),
});
