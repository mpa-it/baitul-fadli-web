import { NextResponse } from "next/server";
import { eventTimeLabel, getPublishedEvent } from "@/lib/queries/events";

export const revalidate = 60;

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lipat baris ≤ 73 karakter sesuai RFC 5545. */
const fold = (line: string) => (line.length <= 73 ? line : line.match(/.{1,72}/g)!.join("\r\n "));
const ymd = (d: string) => d.replace(/-/g, "");
const addDays = (d: string, n: number) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day + n)).toISOString().slice(0, 10);
};

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await getPublishedEvent(id);
  if (!e || !e.event_date) return new NextResponse("Acara tidak ditemukan", { status: 404 });

  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Masjid Baitul Fadli//Acara//ID", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT"];
  lines.push(`UID:${e.id}@baitul-fadli`);
  lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}`);
  if (e.start_time) {
    const hhmm = e.start_time.slice(0, 5).replace(":", "");
    const end = e.end_time ? e.end_time.slice(0, 5).replace(":", "") : String(Math.min(2359, Number(hhmm) + 200)).padStart(4, "0");
    lines.push(`DTSTART;TZID=Asia/Jakarta:${ymd(e.event_date)}T${hhmm}00`, `DTEND;TZID=Asia/Jakarta:${ymd(e.event_date)}T${end}00`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${ymd(e.event_date)}`, `DTEND;VALUE=DATE:${ymd(addDays(e.event_date, 1))}`);
  }
  lines.push(`SUMMARY:${esc(e.title)}`);
  if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
  const time = eventTimeLabel(e);
  const desc = [time && `Waktu: ${time}`, e.description].filter(Boolean).join("\n\n");
  if (desc) lines.push(`DESCRIPTION:${esc(desc.slice(0, 1500))}`);
  lines.push("END:VEVENT", "END:VCALENDAR");

  return new NextResponse(lines.map(fold).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="acara-${e.event_date}.ics"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
