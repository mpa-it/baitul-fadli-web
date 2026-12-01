import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import { jakartaToday } from "@/lib/schedule";
import type { Database } from "@/lib/database.types";

export type EventRow = Database["public"]["Tables"]["events"]["Row"];

/** Acara terbit, terurut: mendatang (terdekat dulu) lalu yang sudah lewat. */
export const getPublishedEvents = cache(async (): Promise<{ upcoming: EventRow[]; past: EventRow[] }> => {
  const today = jakartaToday();
  const sb = createPublicClient();
  const [{ data: up }, { data: past }] = await Promise.all([
    sb.from("events").select("*").eq("is_published", true).gte("event_date", today)
      .order("event_date").order("start_time", { nullsFirst: true }).order("created_at").limit(50),
    sb.from("events").select("*").eq("is_published", true).lt("event_date", today)
      .order("event_date", { ascending: false }).limit(12),
  ]);
  return { upcoming: up ?? [], past: past ?? [] };
});

export async function getPublishedEvent(id: string): Promise<EventRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createPublicClient().from("events").select("*").eq("id", id).eq("is_published", true).maybeSingle();
  return data;
}

/** Teks waktu yang tampil: keterangan bebas dari admin, atau jam mulai–selesai. */
export function eventTimeLabel(e: Pick<EventRow, "time_text" | "start_time" | "end_time">): string {
  if (e.time_text) return e.time_text;
  const f = (t: string) => t.slice(0, 5).replace(":", ".");
  if (e.start_time) return `${f(e.start_time)}${e.end_time ? ` – ${f(e.end_time)}` : ""} WIB`;
  return "";
}
