import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { LinkButton } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getDonorData } from "@/lib/queries/donor";
import { PERIOD_STATUS, formatRupiah, type PeriodStatus } from "@/lib/format";

export const metadata = { title: "Riwayat Infaq" };

const PAGE_SIZE = 10;
const SHORT_STATUS: Record<PeriodStatus, string> = { pending: "Menunggu", awaiting_verification: "Dicek", paid: "Lunas", unpaid: "Belum Bayar" };
const MON = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function shortPeriod(key: string) {
  const w = /^(\d{4})-W(\d{2})$/.exec(key);
  if (w) return `Pekan ${Number(w[2])}/${w[1].slice(2)}`;
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  return m ? `${MON[Number(m[2]) - 1]} ${m[1]}` : key;
}
function shortDate(d: string) {
  return `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
}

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
          <Card className="overflow-x-auto !p-0">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="py-2 pl-3 pr-1 text-left font-bold">Periode</th>
                  <th className="px-1 py-2 text-left font-bold">Tempo</th>
                  <th className="px-1 py-2 text-right font-bold">Jumlah (Rp)</th>
                  <th className="py-2 pl-1 pr-3 text-right font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((p) => {
                  const settled = p.status !== "pending" && p.status !== "unpaid";
                  const notes = [
                    p.paid_on && p.due_date > p.paid_on && "Disetor di muka",
                    p.admin_note && `Catatan: ${p.admin_note}`,
                  ].filter(Boolean);
                  return (
                    <tr key={p.id} className="align-top">
                      <td className="whitespace-nowrap py-2 pl-3 pr-1">
                        <span className="block font-semibold leading-tight">{shortPeriod(p.period_key)}</span>
                        {notes.map((n, i) => <span key={i} className="block text-xs leading-tight text-slate-500">{n}</span>)}
                      </td>
                      <td className="whitespace-nowrap px-1 py-2 text-slate-600">{shortDate(p.due_date)}</td>
                      <td className="whitespace-nowrap px-1 py-2 text-right font-semibold tabular-nums">
                        {formatRupiah(settled ? (p.paid_amount ?? p.amount) : p.amount).replace("Rp", "").trim()}
                      </td>
                      <td className="py-2 pl-1 pr-3 text-right">
                        <Badge tone={PERIOD_STATUS[p.status].tone} className="px-2 py-0 text-[0.7rem]">{SHORT_STATUS[p.status]}</Badge>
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
