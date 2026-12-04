/** Buku Panduan Penyumbang (PDF). Perbarui nilai ini bila berkas di public/panduan/ diganti. */
export const GUIDE = {
  title: "Buku Panduan Penyumbang",
  pdf: "/panduan/Panduan-Donatur-MBF.pdf",
  shortPdf: "/panduan.pdf",
  cover: "/images/panduan-cover.jpg",
  fileName: "Panduan-Donatur-MBF.pdf",
  pages: 12,
  size: "2,9 MB",
  contents: [
    ["Membuka dan memasang aplikasi", 3],
    ["Membuat akun dan masuk", 4],
    ["Mengenal halaman Beranda", 5],
    ["Mengatur infaq rutin", 6],
    ["Cara membayar: QRIS, transfer, tunai", 7],
    ["Konfirmasi: tombol “Saya Sudah Bayar”", 8],
    ["Shodaqoh / Infaq Lain", 9],
    ["Riwayat dan laporan keuangan", 10],
    ["Profil, Telegram, dan keamanan akun", 11],
    ["Pertanyaan yang sering diajukan", 12],
  ] as Array<[string, number]>,
} as const;
