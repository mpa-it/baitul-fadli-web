import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ACCOUNT_LABEL, ACCOUNT_SHORT } from "@/lib/accounts";
import { formatDate, formatRupiah } from "@/lib/format";
import { jakartaToday } from "@/lib/schedule";
import { incomeFilterSchema } from "@/lib/validation";

export const metadata = { title: "Rincian Pemasukan" };

const PAGE_SIZE = 20;
const SOURCE_LABEL: Record<string, string> = {
  donatur_tetap: "Donatur Tetap (komitmen)",
  donasi_donatur: "Donasi Donatur / Infaq Lain",
  manual: "Input Manual (kotak amal, transfer, lainnya)",
};
const SOURCE_SHORT: Record<string, string> = { donatur_tetap: "Donatur Tetap", donasi_donatur: "Donasi Donatur", manual: "Manual" };

type Group = { key: string; label: string; total: number; count: number };
const sortDesc = (a: Group, b: Group) => b.total - a.total;
const pct = (v: number, total: number) => (total > 0 ? `${((v / total) * 100).toFixed(1).replace(".", ",")}%` : "0%");

function GroupTable({ title, groups, total, trxCount }: { title: string; groups: Group[]; total: number; trxCount: number }) {
  const th = "px-3 py-3 font-semibold sm:px-4";
  return (
    <Card className="overflow-x-auto !p-0">
      <h2 className="px-4 pt-4 text-lg font-bold">{title}</h2>
      <table className="mt-2 w-full min-w-[22rem] text-left text-base">
        <thead className="bg-slate-50 text-sm text-slate-600">
          <tr>
            <th className={th}>{title.replace("Per ", "")}</th>
            <th className={`${th} text-right`}>Transaksi</th>
            <th className={`${th} text-right`}>Total</th>
            <th className={`${th} text-right`}>%</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {groups.map((g) => (
            <tr key={g.key}>
              <td className="px-3 py-2.5 font-medium sm:px-4">
                {g.label}
                <div className="mt-1 h-1.5 w-full max-w-40 rounded-full bg-slate-100" aria-hidden>
                  <div className="h-1.5 rounded-full bg-emerald-600" style={{ width: pct(g.total, total) }} />
                </div>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums sm:px-4">{g.count}</td>
              <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-700 sm:px-4">{formatRupiah(g.total)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums text-slate-600 sm:px-4">{pct(g.total, total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50 font-bold">
          <tr>
            <td className="px-3 py-3 sm:px-4">Jumlah</td>
            <td className="px-3 py-3 text-right tabular-nums sm:px-4">{trxCount}</td>
            <td className="px-3 py-3 text-right tabular-nums text-emerald-700 sm:px-4">{formatRupiah(total)}</td>
            <td className="px-3 py-3 text-right sm:px-4">100%</td>
          </tr>
        </tfoot>
      </table>
    </Card>
  );
}

export default async function IncomeBreakdownPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = jakartaToday();
  const f = incomeFilterSchema.safeParse({ start: sp.start || undefined, end: sp.end || undefined, category: sp.category || undefined });
  const filter = f.success ? f.data : {};
  let start = filter.start ?? `${today.slice(0, 7)}-01`;
  let end = filter.end ?? today;
  if (start > end) [start, end] = [end, start];
  const category = filter.category ?? null;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let txQuery = supabase
    .from("transactions")
    .select("id, transaction_date, description, amount, account_id, donation_period_id, voluntary_donation_id, categories(name)", { count: "exact" })
    .eq("type", "income")
    .gte("transaction_date", start)
    .lte("transaction_date", end)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (category) txQuery = txQuery.eq("category_id", category);

  const [{ data: rows, error }, { data: cats }, { data: txs, count }] = await Promise.all([
    supabase.rpc("get_income_breakdown", { p_start: start, p_end: end, p_category: category ?? undefined }),
    supabase.from("categories").select("id, name").eq("type", "income").order("sort_order").order("name"),
    txQuery,
  ]);

  const list = rows ?? [];
  const total = list.reduce((s, r) => s + Number(r.total), 0);
  const trxCount = list.reduce((s, r) => s + Number(r.cnt), 0);
  const group = (keyOf: (r: (typeof list)[number]) => [string, string]) => {
    const m = new Map<string, Group>();
    for (const r of list) {
      const [key, label] = keyOf(r);
      const g = m.get(key) ?? { key, label, total: 0, count: 0 };
      g.total += Number(r.total);
      g.count += Number(r.cnt);
      m.set(key, g);
    }
    return [...m.values()].sort(sortDesc);
  };
  const byCategory = group((r) => [r.category_id, r.category_name]);
  const bySource = group((r) => [r.source, SOURCE_LABEL[r.source] ?? r.source]);
  const byAccount = group((r) => [r.account_id, ACCOUNT_LABEL[r.account_id] ?? r.account_id]);
  const top = byCategory[0];
  const catName = category ? (cats ?? []).find((c) => c.id === category)?.name : null;
  const exportParams: Record<string, string | undefined> = { start, end, category: category ?? undefined };
  const th = "px-3 py-3 font-semibold sm:px-4";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rincian Pemasukan"
        description="Sumber dan kategori pemasukan dari transaksi yang sudah masuk saldo. Pengeluaran tidak dirinci di sini."
        action={
          <Link href="/admin/laporan" className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50">
            <ChevronLeft className="size-4" aria-hidden /> Laporan
          </Link>
        }
      />

      <Card>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <label className="space-y-1">
            <span className="block font-semibold">Dari Tanggal</span>
            <input type="date" name="start" defaultValue={start} max={today} className="block min-h-11 w-full rounded-xl border border-slate-300 px-3" />
          </label>
          <label className="space-y-1">
            <span className="block font-semibold">Sampai Tanggal</span>
            <input type="date" name="end" defaultValue={end} max={today} className="block min-h-11 w-full rounded-xl border border-slate-300 px-3" />
          </label>
          <label className="space-y-1">
            <span className="block font-semibold">Kategori</span>
            <select name="category" defaultValue={category ?? ""} className="block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
              <option value="">Semua kategori</option>
              {(cats ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <Button type="submit" variant="secondary" className="flex-1">Terapkan</Button>
            <Link href="/admin/laporan/pemasukan" className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 font-semibold text-slate-700 hover:bg-slate-50">Atur Ulang</Link>
          </div>
        </form>
        <p className="mt-3 text-sm text-slate-600">
          Periode {formatDate(start, { short: true })} – {formatDate(end, { short: true })}
          {catName ? ` · kategori ${catName}` : " · semua kategori"}
        </p>
      </Card>

      {error ? (
        <EmptyState title="Rincian belum tersedia" description="Jalankan SQL migrasi terbaru di Supabase agar fitur rincian pemasukan aktif." />
      ) : !list.length ? (
        <EmptyState title="Tidak ada pemasukan" description="Tidak ada transaksi pemasukan pada periode dan kategori yang dipilih." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            <StatCard label="Total Pemasukan" value={formatRupiah(total)} tone="success" />
            <StatCard label="Jumlah Transaksi" value={String(trxCount)} />
            <StatCard label="Kategori Terbesar" value={top ? top.label : "-"} tone="brand" />
          </div>
          <GroupTable title="Per Kategori" groups={byCategory} total={total} trxCount={trxCount} />
          <div className="grid gap-6 lg:grid-cols-2">
            <GroupTable title="Per Sumber" groups={bySource} total={total} trxCount={trxCount} />
            <GroupTable title="Per Akun" groups={byAccount} total={total} trxCount={trxCount} />
          </div>

          <section aria-labelledby="rincian" className="space-y-3">
            <h2 id="rincian" className="text-lg font-bold">Daftar Transaksi Pemasukan ({count ?? 0})</h2>
            <Card className="overflow-x-auto !p-0">
              <table className="w-full min-w-[40rem] text-left text-base">
                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className={th}>Tanggal</th>
                    <th className={th}>Keterangan</th>
                    <th className={th}>Sumber</th>
                    <th className={th}>Akun</th>
                    <th className={`${th} text-right`}>Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(txs ?? []).map((t) => (
                    <tr key={t.id} className="align-top">
                      <td className="whitespace-nowrap px-3 py-2.5 sm:px-4">{formatDate(t.transaction_date, { short: true })}</td>
                      <td className="px-3 py-2.5 sm:px-4">
                        <Link href={`/admin/keuangan/${t.id}`} className="font-medium hover:underline">{t.description}</Link>
                        <div className="mt-1"><Badge tone="success">{t.categories?.name ?? "-"}</Badge></div>
                      </td>
                      <td className="px-3 py-2.5 text-sm sm:px-4">{SOURCE_SHORT[t.donation_period_id ? "donatur_tetap" : t.voluntary_donation_id ? "donasi_donatur" : "manual"]}</td>
                      <td className="px-3 py-2.5 sm:px-4"><Badge tone={t.account_id === "bsi" ? "info" : "neutral"}>{ACCOUNT_SHORT[t.account_id] ?? t.account_id}</Badge></td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-700 sm:px-4">{formatRupiah(Number(t.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/laporan/pemasukan" baseParams={exportParams} />
          </section>
        </>
      )}
    </div>
  );
}
