import { BookOpen, Download, ExternalLink, FileText, MessageCircle, Smartphone } from "lucide-react";
import { CopyButton } from "@/components/public/copy-button";
import { GUIDE } from "@/lib/guide-info";
import { publicEnv } from "@/lib/env";

/** Halaman unduh Buku Panduan: dapat dibuka siapa saja tanpa login. */
export function GuidePage() {
  const pageUrl = `${publicEnv.siteUrl}/panduan`;
  const shareText = `Buku Panduan Aplikasi Masjid Baitul Fadli (PDF): ${pageUrl}`;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">Buku Panduan Aplikasi</h1>
        <p className="mt-1 text-slate-600">Cara memakai aplikasi langkah demi langkah, lengkap dengan gambar. Gratis dan tanpa perlu masuk akun.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-5 sm:flex-row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={GUIDE.cover}
            alt={`Sampul ${GUIDE.title} Masjid Baitul Fadli`}
            width={744}
            height={1053}
            className="mx-auto w-44 shrink-0 rounded-xl border border-slate-200 shadow-md sm:mx-0"
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold text-brand-900">{GUIDE.title}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1"><FileText className="size-4" aria-hidden /> PDF</span>
              <span>{GUIDE.pages} halaman</span>
              <span>{GUIDE.size}</span>
            </p>
            <p className="mt-3 text-slate-700">Untuk penyumbang dan jamaah: daftar akun, mengatur infaq rutin, cara membayar, konfirmasi, hingga melihat laporan keuangan masjid.</p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                href={GUIDE.pdf}
                download={GUIDE.fileName}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 px-6 text-base font-bold text-white hover:bg-brand-800"
              >
                <Download className="size-5" aria-hidden /> Unduh Panduan (PDF)
              </a>
              <a
                href={GUIDE.pdf}
                target="_blank"
                rel="noopener"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 font-semibold text-slate-800 hover:bg-slate-50"
              >
                <ExternalLink className="size-4" aria-hidden /> Buka di tab baru
              </a>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 px-4 font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                <MessageCircle className="size-4" aria-hidden /> Bagikan via WhatsApp
              </a>
              <CopyButton text={pageUrl} label="Salin tautan" />
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="isi" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 id="isi" className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <BookOpen className="size-5 text-accent-700" aria-hidden /> Isi buku panduan
        </h2>
        <ol className="mt-3 divide-y divide-slate-100">
          {GUIDE.contents.map(([t, p], i) => (
            <li key={t} className="flex items-baseline gap-3 py-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-sm font-bold text-white">{i + 1}</span>
              <span className="flex-1 text-slate-800">{t}</span>
              <span className="text-sm font-semibold tabular-nums text-brand-800">hal. {p}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border border-slate-200 border-l-4 border-l-accent-500 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 font-bold text-slate-900">
          <Smartphone className="size-5 text-accent-700" aria-hidden /> Setelah diunduh, di mana filenya?
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
          <li><b>Android:</b> buka aplikasi <i>Files</i> / <i>File Saya</i> lalu folder <b>Download</b>, atau tekan notifikasi unduhan.</li>
          <li><b>iPhone:</b> buka aplikasi <i>Berkas</i> (Files) lalu folder <b>Unduhan</b>. Atau pilih <i>Buka di tab baru</i> dan simpan lewat tombol Bagikan.</li>
          <li>Berkas ini juga bisa dicetak. Untuk bapak/ibu yang lebih nyaman membaca di kertas, minta bantuan pengurus mencetaknya.</li>
        </ul>
      </section>

      <p className="text-center text-sm text-slate-600">Butuh bantuan? Hubungi pengurus: <a className="font-semibold text-brand-800 underline underline-offset-4" href="tel:081249223871">0812 4922 3871</a></p>
    </div>
  );
}
