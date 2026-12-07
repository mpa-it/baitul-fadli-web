/** Informasi cara berinfaq dari takmir. Ubah di sini bila nomor/jadwal berubah. */
export const DONATION_INFO = {
  /** Tanggal mulai program infaq rutin (sesuai pengumuman takmir). */
  startLabel: "1 Desember 2026",
  /**
   * Tanggal mulai pembuatan komitmen & pengingat otomatis. Saat ini DIHIDUPKAN lebih awal untuk uji coba.
   * Setelah uji coba selesai, ubah menjadi "2026-12-01" agar komitmen baru dibuat mulai tanggal pengumuman.
   */
  billingStartDate: "2026-11-01",
  window: "tanggal 01 – 10 setiap bulan",
  qrisImage: "/images/qris-mbf.jpg",
  qrisTitle: "Infaq Shodaqoh Operasional",
  bank: { name: "Bank Syariah Indonesia (BSI)", number: "7326116224", holder: "Masjid Baitul Fadli" },
  cashCollector: "Sdr. Rifqi",
  confirmPhone: "0812 4922 3871",
} as const;

export function confirmWhatsappUrl(): string {
  const digits = DONATION_INFO.confirmPhone.replace(/\D/g, "").replace(/^0/, "62");
  return `https://wa.me/${digits}`;
}

/** Apakah komitmen & pengingat otomatis sudah boleh dibuat pada tanggal `today` (YYYY-MM-DD)? */
export function programStarted(today: string, startDate: string = DONATION_INFO.billingStartDate): boolean {
  return today >= startDate;
}
