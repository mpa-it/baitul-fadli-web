import { BookOpen, Download } from "lucide-react";

/** Tautan unduh buku panduan penyumbang (PDF). */
export function GuideDownload() {
  return (
    <section className="rounded-2xl border border-slate-200 border-l-4 border-l-accent-500 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-bold text-slate-900">
        <BookOpen className="size-5 text-accent-700" aria-hidden /> Buku Panduan Aplikasi
      </h2>
      <p className="mt-1 text-slate-700">Langkah demi langkah memakai aplikasi, lengkap dengan gambar. Cocok dibaca atau dicetak.</p>
      <a
        href="/panduan/Panduan-Donatur-MBF.pdf"
        download="Panduan-Donatur-MBF.pdf"
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-700 px-5 font-bold text-white hover:bg-brand-800"
      >
        <Download className="size-5" aria-hidden /> Unduh Panduan (PDF)
      </a>
      <a href="/panduan" className="mt-3 block font-semibold text-brand-800 underline underline-offset-4">Lihat isi buku panduan</a>
    </section>
  );
}
