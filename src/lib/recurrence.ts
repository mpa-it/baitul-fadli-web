/**
 * Agenda rutin: tanggal pelaksanaan dihitung dari aturan pengulangan (tanpa menyimpan
 * satu baris per pekan/bulan). Semua tanggal berformat YYYY-MM-DD (kalender Asia/Jakarta).
 * recur_day: mingguan = hari ISO (1=Senin..7=Ahad); bulanan = tanggal 1–31
 * (bulan yang lebih pendek memakai tanggal terakhir bulan itu).
 */
export type Recurrence = "none" | "daily" | "weekly" | "monthly";

export type RecurringRule = {
  recurrence: string;
  recur_day: number | null;
  event_date: string | null; // tanggal mulai
  recurrence_end: string | null;
};

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  none: "Sekali",
  daily: "Setiap hari",
  weekly: "Setiap minggu",
  monthly: "Setiap bulan",
};
export const ISO_DAY_NAMES = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Ahad"] as const;

export function isRecurring(e: { recurrence?: string | null }): boolean {
  return !!e.recurrence && e.recurrence !== "none";
}

function toUTC(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const isoDow = (d: Date) => ((d.getUTCDay() + 6) % 7) + 1;
const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
const monthDate = (y: number, m0: number, day: number) => new Date(Date.UTC(y, m0, Math.min(day, daysInMonth(y, m0))));

/** Pelaksanaan pertama pada/setelah `from` (dan tidak sebelum tanggal mulai); null bila sudah berakhir. */
export function nextOccurrence(rule: RecurringRule, from: string): string | null {
  if (!isRecurring(rule) || !rule.event_date) return null;
  const base = toUTC(rule.event_date > from ? rule.event_date : from);
  let out: Date | null = null;
  if (rule.recurrence === "daily") {
    out = base;
  } else if (rule.recurrence === "weekly") {
    const diff = (((rule.recur_day ?? 1) - isoDow(base)) % 7 + 7) % 7;
    out = new Date(base.getTime() + diff * 86_400_000);
  } else if (rule.recurrence === "monthly") {
    const day = rule.recur_day ?? 1;
    let y = base.getUTCFullYear();
    let m = base.getUTCMonth();
    let cand = monthDate(y, m, day);
    if (cand < base) {
      m += 1;
      if (m > 11) { m = 0; y += 1; }
      cand = monthDate(y, m, day);
    }
    out = cand;
  }
  if (!out) return null;
  const res = fmt(out);
  return rule.recurrence_end && res > rule.recurrence_end ? null : res;
}

/** Pelaksanaan terakhir pada/sebelum `upTo` (dan tidak sebelum tanggal mulai); null bila belum ada. */
export function previousOccurrence(rule: RecurringRule, upTo: string): string | null {
  if (!isRecurring(rule) || !rule.event_date) return null;
  const limit = rule.recurrence_end && rule.recurrence_end < upTo ? rule.recurrence_end : upTo;
  const top = toUTC(limit);
  let out: Date | null = null;
  if (rule.recurrence === "daily") {
    out = top;
  } else if (rule.recurrence === "weekly") {
    const back = ((isoDow(top) - (rule.recur_day ?? 1)) % 7 + 7) % 7;
    out = new Date(top.getTime() - back * 86_400_000);
  } else if (rule.recurrence === "monthly") {
    const day = rule.recur_day ?? 1;
    let y = top.getUTCFullYear();
    let m = top.getUTCMonth();
    let cand = monthDate(y, m, day);
    if (cand > top) {
      m -= 1;
      if (m < 0) { m = 11; y -= 1; }
      cand = monthDate(y, m, day);
    }
    out = cand;
  }
  if (!out) return null;
  const res = fmt(out);
  return res < rule.event_date ? null : res;
}

/** Beberapa pelaksanaan berikutnya mulai `from`. */
export function upcomingOccurrences(rule: RecurringRule, from: string, count: number): string[] {
  const out: string[] = [];
  let cursor = from;
  while (out.length < count) {
    const n = nextOccurrence(rule, cursor);
    if (!n) break;
    out.push(n);
    const d = toUTC(n);
    d.setUTCDate(d.getUTCDate() + 1);
    cursor = fmt(d);
  }
  return out;
}

/** "Setiap hari", "Setiap Selasa", "Setiap tanggal 15". */
export function recurrenceLabel(e: { recurrence?: string | null; recur_day?: number | null }): string {
  if (e.recurrence === "daily") return "Setiap hari";
  if (e.recurrence === "weekly") return `Setiap ${ISO_DAY_NAMES[(e.recur_day ?? 1) - 1]}`;
  if (e.recurrence === "monthly") return `Setiap tanggal ${e.recur_day ?? 1}`;
  return "";
}

/**
 * Tampilan satu agenda rutin: `event_date` diganti dengan pelaksanaan berikutnya
 * (atau yang terakhir bila sudah berakhir); `start_date` menyimpan tanggal mulai asli.
 */
export function toEventItem<T extends RecurringRule>(e: T, today: string): T & { start_date: string | null; ended: boolean } {
  if (!isRecurring(e)) return { ...e, start_date: e.event_date, ended: false };
  const next = nextOccurrence(e, today);
  if (next) return { ...e, event_date: next, start_date: e.event_date, ended: false };
  return { ...e, event_date: previousOccurrence(e, today) ?? e.event_date, start_date: e.event_date, ended: true };
}
