import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, CircleHelp, Hourglass, MessageCircle, Pause, Phone, Search, XCircle } from "lucide-react";
import type { ComponentType } from "react";
import { Flash } from "@/components/ui/flash";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { MONTH_RE, currentMonth, getDonorBoard, shiftMonth, type BoardRow, type BoardStatus } from "@/lib/queries/donor-board";
import { FREQUENCY_LABEL, formatDate, formatRupiah, scheduleLabel } from "@/lib/format";
import { publicEnv } from "@/lib/env";
import { cn } from "@/lib/cn";

export const metadata = { title: "Penyumbang Tetap" };

type Tab = "semua" | "belum" | "dicek" | "sudah" | "belum_tempo" | "nonaktif";

const STATUS: Record<BoardStatus, { title: string; short: string; icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>; box: string; pill: string; tile: string; hint: string }> = {
  belum: {
    title: "Belum Bayar",
    short: "BELUM BAYAR",
    icon: XCircle,
    box: "border-l-red-600",
    pill: "bg-red-700 text-white",
    tile: "border-red-600 bg-red-50 text-red-900",
    hint: "Perlu diingatkan",
  },
  dicek: {
    title: "Menunggu Dicek",
    short: "MENUNGGU DICEK",
    icon: Hourglass,
    box: "border-l-sky-600",
    pill: "bg-sky-700 text-white",
    tile: "border-sky-600 bg-sky-50 text-sky-900",
    hint: "Sudah lapor transfer, tinggal dicek",
  },
  sudah: {
    title: "Sudah Bayar",
    short: "SUDAH BAYAR",
    icon: CheckCircle2,
    box: "border-l-emerald-600",
    pill: "bg-emerald-700 text-white",
    tile: "border-emerald-600 bg-emerald-50 text-emerald-900",
    hint: "Sudah lunas",
  },
  belum_tempo: {
    title: "Belum Jatuh Tempo",
    short: "BELUM JATUH TEMPO",
    icon: CircleHelp,
    box: "border-l-slate-400",
    pill: "bg-slate-600 text-white",
    tile: "border-slate-400 bg-slate-50 text-slate-800",
    hint: "Tagihan belum terbit",
  },
  nonaktif: {
    title: "Dijeda / Berhenti",
    short: "TIDAK AKTIF",
    icon: Pause,
    box: "border-l-slate-300",
    pill: "bg-slate-500 text-white",
    tile: "border-slate-300 bg-white text-slate-700",
    hint: "Tidak ditagih",
  },
};
const ORDER: BoardStatus[] = ["belum", "dicek", "sudah", "belum_tempo", "nonaktif"];
const TAB_FROM_OLD: Record<string, Tab> = { unpaid: "belum", all: "semua", active: "semua", paused: "nonaktif", stopped: "nonaktif" };

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

function waLink(r: BoardRow, month: string) {
  const digits = r.phone.replace(/[^0-9]/g, "").replace(/^0/, "62");
  const text = [
    `Assalamu'alaikum Bapak/Ibu ${r.name},`,
    `kami dari pengurus Masjid Baitul Fadli. Mohon izin mengingatkan infaq rutin ${monthLabel(month)} sebesar ${formatRupiah(r.amount)}.`,
    `Jika sudah transfer, mohon konfirmasi lewat menu "Konfirmasi Transfer" di aplikasi: ${publicEnv.siteUrl}/akun/konfirmasi`,
    "Jazakumullahu khairan.",
  ].join("\n");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function DonorRow({ r, month }: { r: BoardRow; month: string }) {
  const s = STATUS[r.status];
  const Icon = s.icon;
  return (
    <li className={cn("overflow-hidden rounded-2xl border border-slate-300 border-l-8 bg-white shadow-sm", s.box)}>
      <Link href={`/admin/donatur/${r.user_id}`} className="flex items-center gap-4 p-4 hover:bg-slate-50 sm:p-5">
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xl font-extrabold leading-snug text-slate-900 sm:text-2xl">{r.name}</p>
          <p className="text-lg text-slate-700">
            <b className="tabular-nums">{formatRupiah(r.amount)}</b> · {FREQUENCY_LABEL[r.frequency]} · {scheduleLabel(r)}
          </p>
          <p className={cn("inline-flex items-center gap-2 rounded-xl px-4 py-2 text-lg font-extrabold tracking-wide", s.pill)}>
            <Icon className="size-6" aria-hidden /> {s.short}
          </p>
          {r.status === "belum" && r.dueDate && <p className="text-lg font-semibold text-red-800">Jatuh tempo {formatDate(r.dueDate, { weekday: true })}</p>}
          {r.status === "sudah" && r.paid > 0 && <p className="text-lg text-emerald-900">Terbayar {formatRupiah(r.paid)}</p>}
          {r.subStatus !== "active" && <p className="text-lg font-semibold text-slate-700">{r.subStatus === "paused" ? "Sedang dijeda" : "Sudah berhenti"}</p>}
        </div>
        <ChevronRight className="size-7 shrink-0 text-slate-400" aria-hidden />
      </Link>
      {r.status === "belum" && r.phone && (
        <div className="flex flex-wrap gap-3 border-t border-slate-200 bg-slate-50 p-4">
          <a
            href={waLink(r, month)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-lg font-bold text-white hover:bg-emerald-800"
          >
            <MessageCircle className="size-6" aria-hidden /> Ingatkan via WhatsApp
          </a>
          <a href={`tel:${r.phone}`} className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-slate-400 bg-white px-5 text-lg font-bold text-slate-800 hover:bg-slate-100">
            <Phone className="size-6" aria-hidden /> Telepon
          </a>
        </div>
      )}
    </li>
  );
}

export default async function DonorsPage({ searchParams }: { searchParams: Promise<{ bulan?: string; tampil?: string; filter?: string; q?: string; deleted?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const month = sp.bulan && MONTH_RE.test(sp.bulan) ? sp.bulan : currentMonth();
  const wanted = sp.tampil ?? TAB_FROM_OLD[sp.filter ?? ""] ?? "semua";
  const tab: Tab = (["semua", ...ORDER] as string[]).includes(wanted) ? (wanted as Tab) : "semua";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const board = await getDonorBoard(month, q);
  const activeTotal = board.counts.belum + board.counts.dicek + board.counts.sudah + board.counts.belum_tempo;
  const href = (over: { tampil?: string; bulan?: string }) =>
    `/admin/donatur?bulan=${over.bulan ?? month}&tampil=${over.tampil ?? tab}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const pct = board.billedTotal > 0 ? Math.min(100, Math.round((board.paidTotal / board.billedTotal) * 100)) : 0;

  const groups = (tab === "semua" ? ORDER.filter((k) => k !== "nonaktif") : [tab as BoardStatus]).map((k) => ({ key: k, rows: board.rows.filter((r) => r.status === k) }));

  return (
    <div className="space-y-6">
      <Flash params={sp} />
      <PageHeader title="Penyumbang Tetap" description={`${activeTotal} penyumbang aktif · pantau siapa yang sudah dan belum membayar.`} />

      <nav aria-label="Pilih bulan" className="flex items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-white p-3">
        <Link href={href({ bulan: shiftMonth(month, -1) })} className="flex min-h-12 items-center gap-1 rounded-xl border-2 border-slate-300 px-4 text-lg font-bold hover:bg-slate-50" aria-label="Bulan sebelumnya">
          <ChevronLeft className="size-6" aria-hidden /> <span className="hidden sm:inline">Sebelumnya</span>
        </Link>
        <div className="text-center">
          <p className="text-2xl font-extrabold text-slate-900">{monthLabel(month)}</p>
          {month !== currentMonth() && (
            <Link href={href({ bulan: currentMonth() })} className="text-base font-semibold text-brand-800 underline underline-offset-4">Ke bulan ini</Link>
          )}
        </div>
        <Link href={href({ bulan: shiftMonth(month, 1) })} className="flex min-h-12 items-center gap-1 rounded-xl border-2 border-slate-300 px-4 text-lg font-bold hover:bg-slate-50" aria-label="Bulan berikutnya">
          <span className="hidden sm:inline">Berikutnya</span> <ChevronRight className="size-6" aria-hidden />
        </Link>
      </nav>

      <section aria-label="Ringkasan" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(["belum", "dicek", "sudah", "belum_tempo"] as const).map((k) => {
          const s = STATUS[k];
          const Icon = s.icon;
          return (
            <Link
              key={k}
              href={href({ tampil: tab === k ? "semua" : k })}
              aria-current={tab === k ? "true" : undefined}
              className={cn("rounded-2xl border-2 p-4 transition-shadow hover:shadow-md", s.tile, tab === k && "ring-4 ring-brand-600/40")}
            >
              <p className="flex items-center gap-2 text-lg font-bold"><Icon className="size-6" aria-hidden /> {s.title}</p>
              <p className="mt-1 text-5xl font-extrabold tabular-nums">{board.counts[k]}</p>
              <p className="mt-1 text-base">{s.hint}</p>
            </Link>
          );
        })}
      </section>

      {board.billedTotal > 0 && (
        <section aria-label="Terkumpul" className="rounded-2xl border border-slate-300 bg-white p-4">
          <p className="text-lg text-slate-700">
            Terkumpul <b className="text-2xl text-emerald-800 tabular-nums">{formatRupiah(board.paidTotal)}</b> dari tagihan <b className="tabular-nums">{formatRupiah(board.billedTotal)}</b>
          </p>
          <div className="mt-2 h-4 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Persentase terkumpul">
            <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-base text-slate-600">{pct}% sudah lunas</p>
        </section>
      )}

      <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="bulan" value={month} />
        <input type="hidden" name="tampil" value={tab} />
        <label className="flex-1 space-y-1">
          <span className="block text-lg font-semibold">Cari nama penyumbang</span>
          <input name="q" defaultValue={q} placeholder="Ketik nama…" className="block min-h-12 w-full rounded-xl border-2 border-slate-300 px-4 text-lg" />
        </label>
        <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 px-6 text-lg font-bold text-white hover:bg-brand-800">
          <Search className="size-5" aria-hidden /> Cari
        </button>
      </form>

      <nav aria-label="Tampilkan" className="flex flex-wrap gap-2">
        {([
          ["semua", `Semua (${activeTotal})`],
          ["belum", `Belum Bayar (${board.counts.belum})`],
          ["dicek", `Menunggu Dicek (${board.counts.dicek})`],
          ["sudah", `Sudah Bayar (${board.counts.sudah})`],
          ["nonaktif", `Dijeda / Berhenti (${board.counts.nonaktif})`],
        ] as const).map(([k, label]) => (
          <Link
            key={k}
            href={href({ tampil: k })}
            aria-current={tab === k ? "page" : undefined}
            className={cn(
              "inline-flex min-h-12 items-center rounded-full border-2 px-5 text-lg font-bold",
              tab === k ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      {board.rows.length === 0 ? (
        <EmptyState title="Belum ada penyumbang tetap" description="Penyumbang yang mengatur infaq rutin akan tampil di sini." />
      ) : (
        <div className="space-y-8">
          {groups.map(({ key, rows }) => {
            const s = STATUS[key];
            if (tab === "semua" && !rows.length) return null;
            return (
              <section key={key} aria-labelledby={`g-${key}`} className="space-y-3">
                <h2 id={`g-${key}`} className="flex items-center gap-3 text-2xl font-extrabold text-slate-900">
                  <span className={cn("rounded-xl px-3 py-1 text-xl", s.pill)}>{rows.length}</span> {s.title}
                </h2>
                {rows.length ? (
                  <ul className="space-y-3">{rows.map((r) => <DonorRow key={r.id} r={r} month={month} />)}</ul>
                ) : (
                  <p className="rounded-2xl border border-slate-300 bg-white p-5 text-lg text-slate-700">Tidak ada yang berstatus “{s.title}” pada {monthLabel(month)}.</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
