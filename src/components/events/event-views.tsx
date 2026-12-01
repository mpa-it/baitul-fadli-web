import Link from "next/link";
import { ArrowLeft, CalendarDays, CalendarPlus, Clock, ExternalLink, MapPin, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/public/copy-button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { eventTimeLabel, type EventRow } from "@/lib/queries/events";
import { formatDate } from "@/lib/format";
import { jakartaToday } from "@/lib/schedule";
import { publicEnv } from "@/lib/env";
import { publicMediaUrl } from "@/lib/storage";

/** Kartu acara ringkas (poster kecil + info). */
export function EventCard({ event: e, basePath }: { event: EventRow; basePath: string }) {
  const poster = publicMediaUrl(e.image_path);
  const today = jakartaToday();
  const time = eventTimeLabel(e);
  return (
    <Link
      href={`${basePath}/${e.id}`}
      className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition-colors hover:border-brand-600"
    >
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" loading="lazy" className="h-28 w-[5.2rem] shrink-0 rounded-xl border border-slate-200 object-cover sm:h-32 sm:w-24" />
      ) : (
        <span className="flex h-28 w-[5.2rem] shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 sm:h-32 sm:w-24">
          <CalendarDays className="size-8" aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {e.event_date === today && <Badge tone="warning">Hari ini</Badge>}
          {!e.event_date && <Badge tone="success">Informasi</Badge>}
          {e.category && <Badge tone="info">{e.category}</Badge>}
        </div>
        <p className="mt-1 font-bold leading-snug text-slate-900">{e.title}</p>
        {e.event_date ? (
          <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-700">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden /> {formatDate(e.event_date, { weekday: true })}
          </p>
        ) : (
          !time && e.description && <p className="mt-1 line-clamp-2 text-sm text-slate-700">{e.description.replace(/\s+/g, " ")}</p>
        )}
        {time && (
          <p className="mt-0.5 flex items-start gap-1.5 text-sm text-slate-700">
            <Clock className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden /> {time}
          </p>
        )}
      </div>
    </Link>
  );
}

/** Halaman daftar acara (publik & donatur). */
export function EventsList({ upcoming, info = [], past, basePath }: { upcoming: EventRow[]; info?: EventRow[]; past: EventRow[]; basePath: string }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Acara & Kegiatan" description="Kajian, rapat, dan kegiatan Masjid Baitul Fadli. Terbuka untuk seluruh jamaah." />
      <section aria-labelledby="mendatang" className="space-y-3">
        <h2 id="mendatang" className="text-lg font-bold text-slate-900">Akan Datang</h2>
        {upcoming.length ? (
          <ul className="space-y-3">{upcoming.map((e) => <li key={e.id}><EventCard event={e} basePath={basePath} /></li>)}</ul>
        ) : (
          <EmptyState title="Belum ada acara mendatang" description="Pantau halaman ini untuk kegiatan masjid berikutnya." />
        )}
      </section>
      {info.length > 0 && (
        <section aria-labelledby="informasi" className="space-y-3">
          <h2 id="informasi" className="text-lg font-bold text-slate-900">Informasi & Program</h2>
          <ul className="space-y-3">{info.map((e) => <li key={e.id}><EventCard event={e} basePath={basePath} /></li>)}</ul>
        </section>
      )}
      {past.length > 0 && (
        <section aria-labelledby="lewat" className="space-y-3">
          <h2 id="lewat" className="text-lg font-bold text-slate-700">Sudah Lewat</h2>
          <ul className="space-y-3 opacity-90">{past.map((e) => <li key={e.id}><EventCard event={e} basePath={basePath} /></li>)}</ul>
        </section>
      )}
    </div>
  );
}

/** Ringkasan acara terdekat untuk beranda. */
export function UpcomingEvents({ events, basePath }: { events: EventRow[]; basePath: string }) {
  if (!events.length) return null;
  return (
    <section aria-labelledby="acara-dekat" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="acara-dekat" className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <CalendarDays className="size-5 text-accent-700" aria-hidden /> {events.some((x) => x.event_date) ? "Acara Mendatang" : "Informasi & Program"}
        </h2>
        <Link href={basePath} className="text-sm font-semibold text-brand-800 underline underline-offset-4">Semua acara</Link>
      </div>
      <ul className="space-y-3">{events.slice(0, 2).map((e) => <li key={e.id}><EventCard event={e} basePath={basePath} /></li>)}</ul>
    </section>
  );
}

/** Detail acara: poster, waktu, tempat, deskripsi, bagikan & kalender. */
export function EventDetail({ event: e, basePath }: { event: EventRow; basePath: string }) {
  const poster = publicMediaUrl(e.image_path);
  const time = eventTimeLabel(e);
  const url = `${publicEnv.siteUrl}/acara/${e.id}`;
  const when = [e.event_date && formatDate(e.event_date, { weekday: true }), time].filter(Boolean).join(", ");
  const share = `${e.title}\n${when ? `${when}\n` : ""}${url}`;
  return (
    <article className="space-y-5">
      <Link href={basePath} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-800">
        <ArrowLeft className="size-4" aria-hidden /> Semua acara
      </Link>
      <header>
        {e.category && <Badge tone="info">{e.category}</Badge>}
        <h1 className="mt-1 text-xl font-extrabold leading-snug text-slate-900 sm:text-2xl">{e.title}</h1>
      </header>

      {poster && (
        <a href={poster} target="_blank" rel="noopener" aria-label="Buka poster ukuran penuh" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} alt={`Poster: ${e.title}`} className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 shadow-md" />
        </a>
      )}

      {(e.event_date || time || e.location) && <ul className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {e.event_date && (
          <li className="flex gap-3">
            <CalendarDays className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
            <div><p className="text-sm text-slate-500">Tanggal</p><p className="font-bold">{formatDate(e.event_date, { weekday: true })}</p></div>
          </li>
        )}
        {time && (
          <li className="flex gap-3">
            <Clock className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
            <div><p className="text-sm text-slate-500">Waktu</p><p className="font-bold">{time}</p></div>
          </li>
        )}
        {e.location && (
          <li className="flex gap-3">
            <MapPin className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
            <div><p className="text-sm text-slate-500">Tempat</p><p className="font-bold">{e.location}</p></div>
          </li>
        )}
      </ul>}

      {e.description && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-slate-900">Keterangan</h2>
          <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-800">{e.description}</p>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(share)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 font-bold text-white hover:bg-emerald-800"
        >
          <MessageCircle className="size-5" aria-hidden /> Bagikan via WhatsApp
        </a>
        {e.event_date && (
          <a
            href={`/acara/${e.id}/kalender.ics`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50"
          >
            <CalendarPlus className="size-4" aria-hidden /> Tambah ke kalender
          </a>
        )}
        <CopyButton text={url} label="Salin tautan" />
        {poster && (
          <a href={poster} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50">
            <ExternalLink className="size-4" aria-hidden /> Poster penuh
          </a>
        )}
      </div>
    </article>
  );
}
