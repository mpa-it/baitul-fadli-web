import Link from "next/link";
import { CalendarDays, Plus, Repeat } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Flash } from "@/components/ui/flash";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { eventTimeLabel } from "@/lib/queries/events";
import { publicMediaUrl } from "@/lib/storage";
import { jakartaToday } from "@/lib/schedule";
import { isRecurring, nextOccurrence, recurrenceLabel } from "@/lib/recurrence";
import type { Database } from "@/lib/database.types";

type EventRow = Database["public"]["Tables"]["events"]["Row"];

function EventList({ rows, today }: { rows: EventRow[]; today?: string }) {
  return (
    <ul className="space-y-3">
      {rows.map((e) => (
        <li key={e.id}>
          <Link href={`/admin/agenda/${e.id}`} className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-600">
            {publicMediaUrl(e.image_path) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={publicMediaUrl(e.image_path)!} alt="" loading="lazy" className="h-20 w-16 shrink-0 rounded-lg border border-slate-200 object-cover" />
            ) : (
              isRecurring(e) ? <Repeat className="size-8 shrink-0 text-brand-700" aria-hidden /> : <CalendarDays className="size-8 shrink-0 text-brand-700" aria-hidden />
            )}
            <div className="flex-1">
              <p className="font-bold">{e.title}</p>
              {isRecurring(e) ? (
                <p className="text-sm text-slate-600">
                  <b className="text-brand-800">{recurrenceLabel(e)}</b> {eventTimeLabel(e) && `· ${eventTimeLabel(e)}`} {e.location && `· ${e.location}`}
                  {(() => {
                    const n = today ? nextOccurrence(e, today) : null;
                    return n ? ` · berikutnya ${formatDate(n, { short: true })}` : " · sudah berakhir";
                  })()}
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  {e.event_date ? formatDate(e.event_date, { weekday: true }) : "Tanpa tanggal"} {eventTimeLabel(e) && `· ${eventTimeLabel(e)}`} {e.location && `· ${e.location}`}
                </p>
              )}
              {e.category && <p className="mt-0.5 text-sm font-semibold text-brand-800">{e.category}</p>}
            </div>
            <Badge tone={e.is_published ? "success" : "warning"}>{isRecurring(e) ? (e.is_published ? "Aktif" : "Nonaktif") : e.is_published ? "Terbit" : "Draf"}</Badge>
          </Link>
        </li>
      ))}
    </ul>
    );
}

export const metadata = { title: "Acara & Kegiatan" };

export default async function EventsAdminPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();
  const today = jakartaToday();
  const [{ data: upcomingRaw }, { data: pastRaw }, { data: infoRaw }, { data: recurringAll }] = await Promise.all([
    supabase.from("events").select("*").gte("event_date", today).order("event_date").limit(100),
    supabase.from("events").select("*").lt("event_date", today).order("event_date", { ascending: false }).limit(30),
    supabase.from("events").select("*").is("event_date", null).order("created_at", { ascending: false }).limit(50),
    // Agenda rutin dikelola terpisah dari agenda sekali (kolom baru; kosong bila migrasi belum dijalankan)
    supabase.from("events").select("*").neq("recurrence", "none").order("title").limit(100),
  ]);
  const once = (rows: EventRow[] | null) => (rows ?? []).filter((e) => !isRecurring(e));
  const upcomingAll = once(upcomingRaw);
  const pastAll = once(pastRaw);
  const infoAll = once(infoRaw);

  const drafts = [...upcomingAll, ...infoAll, ...pastAll].filter((e) => !e.is_published);
  const upcoming = upcomingAll.filter((e) => e.is_published);
  const info = infoAll.filter((e) => e.is_published);
  const past = pastAll.filter((e) => e.is_published);

  return (
    <div className="space-y-6">
      <Flash params={sp} />
      <PageHeader
        title="Acara & Kegiatan"
        description="Kelola acara masjid. Acara yang diterbitkan tampil di aplikasi dan bisa dilihat siapa saja tanpa login."
        action={
          <LinkButton href="/admin/agenda/baru">
            <Plus className="size-4" aria-hidden /> Tambah Acara
          </LinkButton>
        }
      />
      {drafts.length > 0 && (
        <>
          <h2 className="text-lg font-bold text-amber-900">Draf (belum terlihat jamaah)</h2>
          <EventList rows={drafts} />
        </>
      )}
      <section aria-labelledby="rutin" className="space-y-3">
        <h2 id="rutin" className="flex items-center gap-2 text-lg font-bold"><Repeat className="size-5 text-brand-700" aria-hidden /> Agenda Rutin</h2>
        {recurringAll?.length ? (
          <EventList rows={recurringAll} today={today} />
        ) : (
          <p className="text-slate-600">Belum ada agenda rutin. Pilih “Agenda Rutin” saat menambah acara untuk kegiatan yang berulang, misalnya tahsin tiap Selasa.</p>
        )}
      </section>
      <h2 className="text-lg font-bold">Akan Datang</h2>
      {upcoming?.length ? <EventList rows={upcoming} /> : <EmptyState title="Belum ada acara mendatang" />}
      {!!info?.length && (
        <>
          <h2 className="pt-4 text-lg font-bold">Informasi & Program (tanpa tanggal)</h2>
          <EventList rows={info} />
        </>
      )}
      <h2 className="pt-4 text-lg font-bold text-slate-700">Sudah Lewat</h2>
      {past?.length ? <EventList rows={past} /> : <p className="text-slate-600">Belum ada.</p>}
    </div>
  );
}
