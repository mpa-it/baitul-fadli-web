import { ArrowDownCircle, ArrowUpCircle, Landmark, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatRupiah } from "@/lib/format";
import type { Breakdown, ReportRow } from "@/lib/queries/public";

type SummaryRow = { label: string; value: number | string | null; icon: ReactNode; tone: "neutral" | "success" | "danger" | "brand" };

const ROW_STYLE: Record<SummaryRow["tone"], { box: string; label: string; value: string }> = {
  neutral: { box: "border-slate-200 bg-white", label: "text-slate-600", value: "text-slate-900" },
  success: { box: "border-slate-200 bg-white", label: "text-slate-600", value: "text-emerald-700" },
  danger: { box: "border-slate-200 bg-white", label: "text-slate-600", value: "text-red-700" },
  brand: { box: "border-brand-800 bg-brand-900", label: "text-brand-100", value: "text-white" },
};

/**
 * Ringkasan 4 angka laporan: tiap angka mendapat BARIS SENDIRI selebar penuh,
 * sehingga angka panjang (atau negatif) tidak pernah terpotong/menumpuk.
 */
export function ReportSummary({ report }: { report: Pick<ReportRow, "opening_balance" | "total_income" | "total_expense" | "closing_balance"> }) {
  const rows: SummaryRow[] = [
    { label: "Saldo Awal", value: report.opening_balance, icon: <Landmark className="size-5" />, tone: "neutral" },
    { label: "Pemasukan", value: report.total_income, icon: <ArrowDownCircle className="size-5" />, tone: "success" },
    { label: "Pengeluaran", value: report.total_expense, icon: <ArrowUpCircle className="size-5" />, tone: "danger" },
    { label: "Saldo Akhir", value: report.closing_balance, icon: <Wallet className="size-5" />, tone: "brand" },
  ];
  return (
    <dl className="space-y-3" aria-label="Ringkasan keuangan">
      {rows.map((r) => {
        const st = ROW_STYLE[r.tone];
        return (
          <div
            key={r.label}
            data-summary-row
            className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border px-4 py-4 shadow-sm", st.box)}
          >
            <dt className={cn("flex items-center gap-2 font-semibold", st.label)}>
              {r.icon}
              {r.label}
            </dt>
            <dd className={cn("ml-auto text-2xl font-extrabold whitespace-nowrap tabular-nums", st.value)}>{formatRupiah(r.value)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function BreakdownBars({ breakdown }: { breakdown: Breakdown | null }) {
  const items = breakdown ?? [];
  if (!items.length) return <p className="text-slate-600">Tidak ada transaksi pada periode ini.</p>;
  const groups: Array<["income" | "expense", string, string]> = [
    ["income", "Rincian Pemasukan", "bg-emerald-600"],
    ["expense", "Rincian Pengeluaran", "bg-red-600"],
  ];
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {groups.map(([type, title, color]) => {
        const rows = items.filter((b) => b.type === type);
        const max = Math.max(1, ...rows.map((r) => Number(r.total)));
        return (
          <div key={type}>
            <h3 className="mb-3 text-base font-bold">{title}</h3>
            {rows.length === 0 ? (
              <p className="text-slate-600">Tidak ada.</p>
            ) : (
              <ul className="space-y-3">
                {rows.map((r) => (
                  <li key={r.category}>
                    <div className="flex justify-between gap-2 text-base">
                      <span className="font-medium text-slate-800">{r.category}</span>
                      <span className="font-semibold tabular-nums">{formatRupiah(r.total)}</span>
                    </div>
                    <div className="mt-1 h-3 rounded-full bg-slate-100" aria-hidden>
                      <div className={`h-3 rounded-full ${color}`} style={{ width: `${(Number(r.total) / max) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
