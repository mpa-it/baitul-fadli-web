import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import { jakartaToday } from "@/lib/schedule";
import { isRecurring, toEventItem } from "@/lib/recurrence";
import type { Database } from "@/lib/database.types";

export type EventRow = Database["public"]["Tables"]["events"]["Row"];

export type EventItem = EventRow & { start_date: string | null; ended: boolean };

/**
 * Acara terbit: mendatang (terdekat dulu), informasi tanpa tanggal, dan yang sudah lewat.
 * Agenda rutin tampil satu kali per jadwal dengan pelaksanaan berikutnya sebagai tanggalnya;
 * agenda rutin yang sudah berakhir masuk ke "Sudah Lewat".
 */
export const getPublishedEvents = cache(async (): Promise<{ upcoming: EventItem[]; info: EventItem[]; past: EventItem[] }> => {
  const today = jakartaToday();
  const sb = createPublicClient();
  const [{ data: up }, { data: past }, { data: info }, { data: rec }] = await Promise.all([
    sb.from("events").select("*").eq("is_published", true).gte("event_date", today)
      .order("event_date").order("start_time", { nullsFirst: true }).order("created_at").limit(50),
    sb.from("events").select("*").eq("is_published", true).lt("event_date", today)
      .order("event_date", { ascending: false }).limit(12),
    // Poster/pengumuman tanpa tanggal (program berjalan, ajakan, dsb.)
    sb.from("events").select("*").eq("is_published", true).is("event_date", null)
      .order("created_at", { ascending: false }).limit(30),
    // Agenda rutin (kolom baru; bila migrasi belum dijalankan hasilnya kosong)
    sb.from("events").select("*").eq("is_published", true).neq("recurrence", "none").limit(100),
  ]);
  const plain = (rows: EventRow[] | null) => (rows ?? []).filter((e) => !isRecurring(e)).map((e) => toEventItem(e, today));
  const series = (rec ?? []).map((e) => toEventItem(e, today));
  const byTime = (a: EventItem, b: EventItem) => (a.start_time ?? "").localeCompare(b.start_time ?? "");
  const upcoming = [...plain(up), ...series.filter((e) => !e.ended)]
    .sort((a, b) => (a.event_date ?? "").localeCompare(b.event_date ?? "") || byTime(a, b));
  const pastAll = [...plain(past), ...series.filter((e) => e.ended)]
    .sort((a, b) => (b.event_date ?? "").localeCompare(a.event_date ?? ""))
    .slice(0, 12);
  return { upcoming, info: plain(info), past: pastAll };
});

export async function getPublishedEvent(id: string): Promise<EventItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createPublicClient().from("events").select("*").eq("id", id).eq("is_published", true).maybeSingle();
  return data ? toEventItem(data, jakartaToday()) : null;
}

/** Teks waktu yang tampil: keterangan bebas dari admin, atau jam mulai–selesai. */
export function eventTimeLabel(e: Pick<EventRow, "time_text" | "start_time" | "end_time">): string {
  if (e.time_text) return e.time_text;
  const f = (t: string) => t.slice(0, 5).replace(":", ".");
  if (e.start_time) return `${f(e.start_time)}${e.end_time ? ` – ${f(e.end_time)}` : ""} WIB`;
  return "";
}
