import { Download, HandCoins, Landmark, MessageCircle, QrCode } from "lucide-react";
import { CopyButton } from "@/components/public/copy-button";
import { GuideDownload } from "@/components/public/guide-download";
import { DONATION_INFO as D, confirmWhatsappUrl } from "@/lib/donation-info";

const optionCard = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

/** Pengumuman & cara berdonasi rutin (QRIS, transfer BSI, tunai). */
export function DonationGuide({ offScheduleHref }: { offScheduleHref?: string }) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">Cara Berdonasi</h1>
        <p className="mt-1 text-slate-600">Informasi donasi rutin untuk biaya operasional Masjid Baitul Fadli.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="space-y-3 leading-relaxed text-slate-800">
          <p className="font-semibold">Assalamu&apos;alaikum wa rahmatullahi wa barakatuh,</p>
          <p>
            Kepada jamaah dan donatur tetap Masjid Baitul Fadli (MBF) yang dirahmati Allah SWT. Atas nama takmir, kami mengucapkan
            terima kasih dan <i>jazakumullahu khairan katsiran</i> atas perkenannya memberikan donasi rutin untuk biaya operasional
            MBF.
          </p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border-l-4 border-l-accent-500 bg-brand-50 p-4">
            <p className="text-sm font-semibold text-slate-600">Program donasi rutin dimulai</p>
            <p className="text-xl font-extrabold text-brand-900">{D.startLabel}</p>
          </div>
          <div className="rounded-xl border-l-4 border-l-accent-500 bg-brand-50 p-4">
            <p className="text-sm font-semibold text-slate-600">Donasi diharapkan pada</p>
            <p className="text-xl font-extrabold text-brand-900">{D.window}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="luar-jadwal" className="rounded-2xl border border-accent-300 bg-accent-50 p-5">
        <h2 id="luar-jadwal" className="text-base font-bold text-slate-900">Tidak bisa di tanggal tersebut? Tidak apa-apa.</h2>
        <p className="mt-1 text-slate-800">
          Donasi boleh disetor <b>kapan saja</b>: lebih awal, terlambat, atau bayar di muka beberapa bulan sekaligus. Donatur terdaftar
          cukup mencatatnya lewat menu <b>Setor Donasi di Luar Jadwal</b>, lalu pengurus akan memverifikasinya.
        </p>
        {offScheduleHref && (
          <a href={offScheduleHref} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800">
            Setor Donasi di Luar Jadwal
          </a>
        )}
      </section>

      <section aria-labelledby="pilihan" className="space-y-4">
        <h2 id="pilihan" className="text-lg font-bold text-slate-900">Pilihan donasi</h2>

        <div className={optionCard}>
          <h3 className="flex items-center gap-2 text-base font-bold">
            <span className="flex size-8 items-center justify-center rounded-full bg-brand-700 text-white">1</span>
            <QrCode className="size-5 text-accent-700" aria-hidden /> Melalui QRIS
          </h3>
          <p className="mt-2 text-slate-700">
            Pindai kode QRIS di bawah dengan aplikasi pembayaran apa pun (m-banking, GoPay, OVO, DANA, dan lainnya).
          </p>
          <a href={D.qrisImage} target="_blank" rel="noopener" className="mt-3 block" aria-label="Buka gambar QRIS ukuran penuh">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={D.qrisImage}
              alt={`QRIS Masjid Baitul Fadli — ${D.qrisTitle}, rekening BSI a.n. ${D.bank.holder}`}
              width={1131}
              height={1600}
              loading="lazy"
              className="mx-auto w-full max-w-sm rounded-2xl border border-slate-200 shadow-sm"
            />
          </a>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <a
              href={D.qrisImage}
              download="QRIS-Masjid-Baitul-Fadli.jpg"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 font-semibold text-white hover:bg-brand-800"
            >
              <Download className="size-4" aria-hidden /> Simpan gambar QRIS
            </a>
          </div>
          <p className="mt-2 text-center text-sm text-slate-500">
            Membayar dari HP yang sama? Simpan gambar, lalu pilih &ldquo;unggah dari galeri&rdquo; di aplikasi pembayaran Anda.
          </p>
        </div>

        <div className={optionCard}>
          <h3 className="flex items-center gap-2 text-base font-bold">
            <span className="flex size-8 items-center justify-center rounded-full bg-brand-700 text-white">2</span>
            <Landmark className="size-5 text-accent-700" aria-hidden /> Transfer (ATM / m-Banking)
          </h3>
          <dl className="mt-3 space-y-2 rounded-xl bg-slate-50 p-4">
            <div>
              <dt className="text-sm text-slate-600">Bank</dt>
              <dd className="font-semibold">{D.bank.name}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-600">Nomor rekening</dt>
              <dd className="text-2xl font-extrabold tracking-wide text-brand-900 tabular-nums">{D.bank.number}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-600">Atas nama</dt>
              <dd className="font-semibold">{D.bank.holder}</dd>
            </div>
          </dl>
          <div className="mt-3">
            <CopyButton text={D.bank.number} label="Salin nomor rekening" />
          </div>
        </div>

        <div className={optionCard}>
          <h3 className="flex items-center gap-2 text-base font-bold">
            <span className="flex size-8 items-center justify-center rounded-full bg-brand-700 text-white">3</span>
            <HandCoins className="size-5 text-accent-700" aria-hidden /> Diambil tunai
          </h3>
          <p className="mt-2 text-slate-700">
            Donasi tunai diambil oleh <b>{D.cashCollector}</b> di rumah Bapak/Ibu. Silakan hubungi untuk mengatur waktunya.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-slate-900">Konfirmasi</h2>
        <p className="mt-1 text-slate-700">
          Setelah berdonasi, mohon konfirmasi melalui aplikasi (tombol <b>&ldquo;Saya Sudah Bayar&rdquo;</b> di Beranda) atau hubungi:
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <a href={`tel:${D.confirmPhone.replace(/\s/g, "")}`} className="text-xl font-extrabold text-brand-900 tabular-nums underline-offset-4 hover:underline">
            {D.confirmPhone}
          </a>
          <a
            href={confirmWhatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 px-4 font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            <MessageCircle className="size-4" aria-hidden /> WhatsApp
          </a>
        </div>
      </section>

      <GuideDownload />

      <p className="text-center text-slate-700">Demikian dan terima kasih. Jazakumullahu khairan.</p>
    </div>
  );
}
