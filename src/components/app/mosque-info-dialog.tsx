"use client";

import { useEffect, useRef } from "react";
import { BookOpen, Info, MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const SEEN_KEY = "bf-intro-seen";
const OPEN_EVENT = "bf-open-info";

export type MosqueInfo = {
  name: string;
  tagline: string;
  summary: string;
  address: string;
  photo: string | null;
  extra: string;
  ctaLabel: string;
  ctaUrl: string;
  closeLabel: string;
  enabled: boolean;
  layout: "standard" | "poster";
  autoOpen: boolean;
  show: { photo: boolean; name: boolean; tagline: boolean; summary: boolean; address: boolean; extra: boolean; cta: boolean; guide: boolean };
};

/** Popup info masjid: tampil otomatis sekali per sesi saat aplikasi dibuka, bisa dibuka lagi lewat tombol ⓘ. */
export function MosqueInfoDialog({ info }: { info: MosqueInfo }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { show } = info;

  useEffect(() => {
    const open = () => ref.current?.showModal();
    window.addEventListener(OPEN_EVENT, open);
    try {
      if (info.enabled && info.autoOpen && !sessionStorage.getItem(SEEN_KEY)) {
        sessionStorage.setItem(SEEN_KEY, "1");
        open();
      }
    } catch {
      // penyimpanan diblokir: jangan paksa popup
    }
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, [info.enabled, info.autoOpen]);

  if (!info.enabled) return null;

  // Mode poster: hanya poster ukuran besar; ketuk poster untuk membuka ukuran penuh (bisa di-zoom).
  if (info.layout === "poster" && info.photo) {
    return (
      <dialog
        ref={ref}
        aria-label={info.name}
        className="m-auto max-h-[94dvh] w-[min(94vw,30rem)] overflow-hidden rounded-3xl bg-white p-0 shadow-2xl open:flex open:flex-col"
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
      >
        <div className="relative min-h-0 flex-1 overflow-auto bg-slate-100">
          <a href={info.photo} target="_blank" rel="noopener noreferrer" aria-label="Buka poster ukuran penuh">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={info.photo} alt={`Poster ${info.name}`} className="mx-auto block h-auto max-h-[72dvh] w-full object-contain" />
          </a>
          <form method="dialog">
            <button className="absolute top-3 right-3 rounded-full bg-white/90 p-1.5 text-slate-700 shadow hover:bg-white" aria-label="Tutup">
              <X className="size-5" />
            </button>
          </form>
        </div>
        <div className="shrink-0 space-y-2 border-t border-slate-200 bg-white p-3">
          {show.cta && info.ctaLabel && info.ctaUrl && (
            <a
              href={info.ctaUrl}
              {...(info.ctaUrl.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="flex min-h-11 items-center justify-center rounded-xl bg-amber-500 px-4 font-bold text-slate-900 hover:bg-amber-400"
            >
              {info.ctaLabel}
            </a>
          )}
          <a href={info.photo} target="_blank" rel="noopener noreferrer" className="block text-center text-sm font-semibold text-brand-800 underline underline-offset-4">
            Lihat poster ukuran penuh (bisa di-zoom)
          </a>
          <form method="dialog">
            <Button type="submit" className="w-full">
              {info.closeLabel}
            </Button>
          </form>
        </div>
      </dialog>
    );
  }

  return (
    <dialog
      ref={ref}
      aria-label={info.name}
      className="m-auto max-h-[90dvh] w-[min(92vw,26rem)] overflow-hidden rounded-3xl p-0 shadow-2xl open:flex open:flex-col"
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close(); // klik di luar kartu menutup popup
      }}
    >
      {show.photo ? (
      <div className={info.photo ? "relative shrink-0 bg-slate-100" : "relative h-52 shrink-0 overflow-hidden bg-gradient-to-b from-[#cfe0f4] via-brand-50 to-white"}>
        {info.photo ? (
          // Poster ditampilkan penuh (tanpa dipotong); tingginya dibatasi agar bagian teks tetap terlihat.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.photo} alt={`Foto ${info.name}`} className="mx-auto block h-auto max-h-[46dvh] w-full object-contain" />
        ) : (
        <>
        <div className="lattice absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" aria-hidden />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/masjid-baitul-fadli.webp"
          alt={`Bangunan ${info.name}`}
          className="absolute bottom-0 left-1/2 h-[92%] w-auto max-w-none -translate-x-1/2 drop-shadow-[0_12px_18px_rgba(15,33,64,0.25)]"
        />
        </>
        )}
        <form method="dialog">
          <button
            className="absolute top-3 right-3 rounded-full bg-white/80 p-1.5 text-slate-700 shadow hover:bg-white"
            aria-label="Tutup"
          >
            <X className="size-5" />
          </button>
        </form>
      </div>
      ) : (
        <form method="dialog" className="flex shrink-0 justify-end px-3 pt-3">
          <button className="rounded-full bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200" aria-label="Tutup">
            <X className="size-5" />
          </button>
        </form>
      )}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-5">
        {(show.name || show.tagline) && (
          <div>
            {show.name && (
              <h2 id="info-masjid-judul" className="text-xl font-extrabold text-slate-900">
                {info.name}
              </h2>
            )}
            {show.tagline && info.tagline && <p className="text-sm text-slate-600">{info.tagline}</p>}
          </div>
        )}
        {show.summary && info.summary && <p className="text-sm leading-relaxed text-slate-700">{info.summary}</p>}
        {show.extra && info.extra && (
          <p className="whitespace-pre-line rounded-xl bg-brand-50 p-3 text-sm leading-relaxed text-brand-900">{info.extra}</p>
        )}
        {show.address && info.address && (
          <p className="flex gap-2 text-sm text-slate-700">
            <MapPin className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden /> {info.address}
          </p>
        )}
      </div>
      <div className="shrink-0 space-y-2 border-t border-slate-200 bg-white p-4">
        {show.cta && info.ctaLabel && info.ctaUrl && (
          <a
            href={info.ctaUrl}
            {...(info.ctaUrl.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="flex min-h-11 items-center justify-center rounded-xl bg-amber-500 px-4 font-bold text-slate-900 hover:bg-amber-400"
          >
            {info.ctaLabel}
          </a>
        )}
        {show.guide && (
          <a href="/panduan" className="flex items-center gap-2 text-sm font-semibold text-brand-800 underline underline-offset-4">
            <BookOpen className="size-4" aria-hidden /> Unduh Buku Panduan Aplikasi (PDF)
          </a>
        )}
        <form method="dialog">
          <Button type="submit" className="w-full">
            {info.closeLabel}
          </Button>
        </form>
      </div>
    </dialog>
  );
}

export function MosqueInfoButton({ enabled = true }: { enabled?: boolean }) {
  if (!enabled) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      className="inline-flex size-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
      aria-label="Info masjid"
      title="Info masjid"
    >
      <Info className="size-5" />
    </button>
  );
}
