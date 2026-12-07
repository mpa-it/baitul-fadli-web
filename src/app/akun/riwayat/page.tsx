import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { PeriodStatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { LinkButton } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getDonorData } from "@/lib/queries/donor";
import { formatDate, formatPeriodKey, formatRupiah } from "@/lib/format";

export const metadata = { title: "Riwayat Infaq" };

const PAGE_SIZE = 10;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireUser("/akun/riwayat");
  const { periods } = await getDonorData(user.id);
  const sp = await searchParams;
  const page = Math.min(Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1), Math.max(1, Math.ceil(periods.length / PAGE_SIZE)));
  const rows = periods.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const paid = periods.filter((p) => p.status === "paid");
  const totalPaid = paid.reduce((s, p) => s + Number(p.paid_amount ?? p.amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Riwayat Infaq" description="Seluruh komitmen dan status pembayaran Anda." />
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Total Infaq Terverifikasi" value={formatRupiah(totalPaid)} tone="brand" />
        <StatCard label="Jumlah Periode Lunas" value={`${paid.length} dari ${periods.length}`} />
      </div>
      {periods.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat"
          description="Komitmen pertama akan muncul saat jadwal infaq Anda tiba."
          action={<LinkButton href="/akun/donasi">Atur Infaq</LinkButton>}
        />
      ) : (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-base">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  {["Periode", "Jumlah & Status"].map((h) => (
                    <th key={h} className="px-2 py-3 text-left first:pl-3 last:text-right text-sm font-bold text-slate-700">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((p) => {
                  const settled = p.status !== "pending" && p.status !== "unpaid";
                  const notes = [
                    p.paid_on && `Setor ${formatDate(p.paid_on)}${p.due_date > p.paid_on ? " (di muka)" : ""}`,
                    p.verified_at && `Diverifikasi ${formatDate(p.verified_at.slice(0, 10))}`,
                    p.admin_note && `Catatan: ${p.admin_note}`,
                  ].filter(Boolean);
                  return (
                    <tr key={p.id}>
                      <td className="px-2 py-3 align-top">
                        <span className="block font-semibold">{formatPeriodKey(p.period_key)}</span>
                        <span className="block text-sm text-slate-600">Jatuh tempo {formatDate(p.due_date)}</span>
                        {notes.map((n, i) => <span key={i} className="block text-sm text-slate-600">{n}</span>)}
                      </td>
                      <td className="px-2 py-3 text-right align-top tabular-nums">
                        <b className="block whitespace-nowrap">{formatRupiah(settled ? (p.paid_amount ?? p.amount) : p.amount)}</b>
                        {settled && p.paid_amount != null && Number(p.paid_amount) !== Number(p.amount) && (
                          <span className="block text-sm text-slate-600">Komitmen {formatRupiah(p.amount)}</span>
                        )}
                        <span className="mt-1 inline-block"><PeriodStatusBadge status={p.status} /></span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <Pagination page={page} pageSize={PAGE_SIZE} total={periods.length} basePath="/akun/riwayat" baseParams={{}} />
        </>
      )}
    </div>
  );
}
