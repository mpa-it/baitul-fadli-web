import Link from "next/link";
import { ChevronRight, QrCode } from "lucide-react";
import { DONATION_INFO as D } from "@/lib/donation-info";

/** Kartu ringkas di beranda yang mengarah ke halaman Cara Berdonasi. */
export function DonationNotice({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-4 rounded-2xl border border-slate-200 border-l-4 border-l-accent-500 bg-white p-4 shadow-sm transition-colors hover:border-brand-600"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-100 text-accent-700">
        <QrCode className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold text-slate-900">Donasi rutin dimulai Bulan {D.startLabel}</h2>
        <p className="text-sm text-slate-600">Donasi {D.window}. Lewat QRIS, transfer BSI, atau diambil tunai.</p>
        <p className="mt-1 text-sm font-semibold text-brand-800">Lihat cara berdonasi</p>
      </div>
      <ChevronRight className="size-5 shrink-0 text-slate-400" aria-hidden />
    </Link>
  );
}
