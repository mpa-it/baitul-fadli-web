/** Informasi cara berdonasi dari takmir. Ubah di sini bila nomor/jadwal berubah. */
export const DONATION_INFO = {
  /** Bulan dimulainya program donasi rutin (sesuai pengumuman takmir). */
  startLabel: "Desember 27",
  window: "tanggal 01 – 10 setiap bulan",
  qrisImage: "/images/qris-mbf.jpg",
  qrisTitle: "Infaq Shodaqoh Operasional",
  bank: { name: "Bank Syariah Indonesia (BSI)", number: "7326116114", holder: "Masjid Baitul Fadli" },
  cashCollector: "Sdr. Rifqi",
  confirmPhone: "0812 4922 3871",
} as const;

export function confirmWhatsappUrl(): string {
  const digits = DONATION_INFO.confirmPhone.replace(/\D/g, "").replace(/^0/, "62");
  return `https://wa.me/${digits}`;
}
