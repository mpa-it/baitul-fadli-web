/** Pengaturan konten popup info masjid (disimpan sebagai JSON di site_settings.popup_settings). */
export type PopupSettings = {
  /** Fitur popup aktif (tombol ⓘ & popup). */
  enabled: boolean;
  /** "standard" = gambar + teks; "poster" = hanya poster ukuran besar (teks disembunyikan). */
  layout: "standard" | "poster";
  /** Tampil otomatis sekali per sesi saat aplikasi dibuka. */
  auto_open: boolean;
  show_photo: boolean;
  show_name: boolean;
  show_tagline: boolean;
  show_summary: boolean;
  show_address: boolean;
  show_extra: boolean;
  show_cta: boolean;
  show_guide: boolean;
  /** Teks khusus; kosong = otomatis dari Pengaturan Profil. */
  title: string;
  description: string;
  extra_text: string;
  cta_label: string;
  cta_url: string;
  close_label: string;
};

export const POPUP_DEFAULTS: PopupSettings = {
  enabled: true,
  layout: "standard",
  auto_open: true,
  show_photo: true,
  show_name: true,
  show_tagline: true,
  show_summary: true,
  show_address: true,
  show_extra: false,
  show_cta: false,
  show_guide: true,
  title: "",
  description: "",
  extra_text: "",
  cta_label: "",
  cta_url: "",
  close_label: "Lanjutkan",
};

const BOOL_KEYS = [
  "enabled", "auto_open", "show_photo", "show_name", "show_tagline", "show_summary",
  "show_address", "show_extra", "show_cta", "show_guide",
] as const;
const TEXT_KEYS = ["title", "description", "extra_text", "cta_label", "cta_url", "close_label"] as const;

/** Baca JSON dari database dengan aman: nilai tak dikenal/rusak diganti bawaan. */
export function parsePopupSettings(raw: unknown): PopupSettings {
  const out: PopupSettings = { ...POPUP_DEFAULTS };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const o = raw as Record<string, unknown>;
  for (const k of BOOL_KEYS) if (typeof o[k] === "boolean") out[k] = o[k];
  for (const k of TEXT_KEYS) if (typeof o[k] === "string") out[k] = o[k];
  if (o.layout === "poster" || o.layout === "standard") out.layout = o.layout;
  if (!out.close_label.trim()) out.close_label = POPUP_DEFAULTS.close_label;
  return out;
}

/** Tautan tombol aksi popup: hanya alamat internal ("/…") atau https://. */
export function safePopupUrl(url: string): string | null {
  const u = url.trim();
  if (/^\/(?!\/)/.test(u) || /^https:\/\//i.test(u)) return u;
  return null;
}
