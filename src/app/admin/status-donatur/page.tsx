import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { jakartaToday } from "@/lib/schedule";
import { formatRupiah } from "@/lib/format";
import { ActionForm, ConfirmButton } from "@/components/ui/form";
import { DonorTransactionForm } from "@/components/admin/donor-transaction-form";
import { postToBalanceAction } from "@/lib/actions/admin-donors";
import { getDonorTransactions, postingEnabled, type DonorTxItem } from "@/lib/queries/posting";
import { ACCOUNT_LABEL } from "@/lib/accounts";

export const metadata = { title: "Status Donatur" };

const PAGE_SIZE = 10;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}
const MON = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Ahad"];
const shortDate = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
const num = (n: number) => formatRupiah(n).replace("Rp", "").trim();
const shortSchedule = (r: { frequency: "weekly" | "monthly"; dow: number | null; dom: number | null }) =>
  r.frequency === "weekly" ? `Mingguan · ${DAYS[(r.dow ?? 1) - 1]}` : `Bulanan · tgl ${r.dom}`;
const pageNum = (v?: string) => Math.max(1, Number.parseInt(v ?? "1", 10) || 1);

type Row = {
  id: string;
  userId: string;
  name: string;
  amount: number;
  frequency: "weekly" | "monthly";
  dow: number | null;
  dom: number | null;
  paid: number;
  paidOn: string | null;
  state: "pending" | "waiting" | "not_due";
  dueDate: string | null;
};

export default async function StatusInfaqPage({ searchParams }: { searchParams: Promise<{ bulan?: string; sudah?: string; belum?: string; tbelum?: string; tsudah?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = jakartaToday().slice(0, 7);
  const month = sp.bulan && MONTH_RE.test(sp.bulan) ? sp.bulan : today;
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const end = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const supabase = await createClient();

  const txEnabled = await postingEnabled(supabase);
  const [{ data: subs }, { data: periods }, { data: donorRows }, { data: catRows }, tx] = await Promise.all([
    supabase
      .from("donor_subscriptions")
      .select("id, user_id, amount, frequency, day_of_week, day_of_month, profiles!inner(full_name)")
      .eq("status", "active")
      .limit(2000),
    supabase.from("donation_periods").select("user_id, amount, paid_amount, status, due_date, verified_at").gte("due_date", start).lte("due_date", end).limit(10000),
    supabase.from("profiles").select("id, full_name, phone").order("full_name").limit(2000),
    supabase.from("categories").select("id, name").eq("type", "income").eq("is_active", true).order("sort_order").order("name"),
    txEnabled ? getDonorTransactions(supabase, start, end) : Promise.resolve({ belum: [] as DonorTxItem[], sudah: [] as DonorTxItem[] }),
  ]);

  const byUser = new Map<string, NonNullable<typeof periods>>();
  for (const p of periods ?? []) byUser.set(p.user_id, [...(byUser.get(p.user_id) ?? []), p]);

  const sudah: Row[] = [];
  const belum: Row[] = [];
  for (const s of subs ?? []) {
    const list = byUser.get(s.user_id) ?? [];
    const open = list.filter((p) => p.status === "pending" || p.status === "unpaid");
    const waiting = list.filter((p) => p.status === "awaiting_verification");
    const done = list.filter((p) => p.status === "paid");
    const row: Row = {
      id: s.id,
      userId: s.user_id,
      name: s.profiles.full_name || "(tanpa nama)",
      amount: Number(s.amount),
      frequency: s.frequency,
      dow: s.day_of_week,
      dom: s.day_of_month,
      paid: done.reduce((t, p) => t + Number(p.paid_amount ?? p.amount), 0),
      paidOn: done.map((p) => p.verified_at).filter(Boolean).sort().pop() ?? null,
      state: open.length ? "pending" : waiting.length ? "waiting" : "not_due",
      dueDate: open.map((p) => p.due_date).sort()[0] ?? null,
    };
    if (list.length && !open.length && !waiting.length) sudah.push(row);
    else belum.push(row);
  }
  const byName = (a: Row, b: Row) => a.name.localeCompare(b.name, "id");
  sudah.sort(byName);
  belum.sort((a, b) => (a.state === b.state ? byName(a, b) : a.state === "pending" ? -1 : b.state === "pending" ? 1 : a.state === "waiting" ? -1 : 1));

  const pSudah = Math.min(pageNum(sp.sudah), Math.max(1, Math.ceil(sudah.length / PAGE_SIZE)));
  const pBelum = Math.min(pageNum(sp.belum), Math.max(1, Math.ceil(belum.length / PAGE_SIZE)));
  const pTBelum = Math.min(pageNum(sp.tbelum), Math.max(1, Math.ceil(tx.belum.length / PAGE_SIZE)));
  const pTSudah = Math.min(pageNum(sp.tsudah), Math.max(1, Math.ceil(tx.sudah.length / PAGE_SIZE)));
  const baseFor = (own: "sudah" | "belum" | "tbelum" | "tsudah") => {
    const cur = { sudah: pSudah, belum: pBelum, tbelum: pTBelum, tsudah: pTSudah };
    const out: Record<string, string | undefined> = { bulan: month };
    for (const k of Object.keys(cur) as Array<keyof typeof cur>) if (k !== own && cur[k] > 1) out[k] = String(cur[k]);
    return out;
  };
  const nav = (delta: number) => `/admin/status-donatur?bulan=${shiftMonth(month, delta)}`;
  const th = "px-3 py-2 text-left text-xs font-bold text-slate-600";
  const td = "px-3 py-2";

  return (
    <div className="space-y-6">
      <PageHeader title="Status Donatur Tetap" description="Pantau donatur tetap yang sudah dan belum memenuhi komitmen infaq pada bulan terpilih." />

      <nav aria-label="Pilih bulan" className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <Link href={nav(-1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-300 px-4 font-semibold hover:bg-slate-50" aria-label="Bulan sebelumnya">
          <ChevronLeft className="size-5" aria-hidden /> <span className="hidden sm:inline">Sebelumnya</span>
        </Link>
        <div className="text-center">
          <p className="text-xl font-extrabold">{monthLabel(month)}</p>
          {month !== today && <Link href={`/admin/status-donatur?bulan=${today}`} className="text-sm font-semibold text-brand-800 underline">Ke bulan ini</Link>}
        </div>
        <Link href={nav(1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-300 px-4 font-semibold hover:bg-slate-50" aria-label="Bulan berikutnya">
          <span className="hidden sm:inline">Berikutnya</span> <ChevronRight className="size-5" aria-hidden />
        </Link>
      </nav>

      {txEnabled && (
        <>
          <DonorTransactionForm
            today={jakartaToday()}
            donors={(donorRows ?? []).map((d) => ({ value: d.id, label: `${d.full_name || "(tanpa nama)"}${d.phone ? ` · ${d.phone}` : ""}` }))}
            categories={(catRows ?? []).map((c) => ({ value: c.id, label: c.name }))}
          />
          <TxSection
            id="tx-belum"
            tone="amber"
            title="Transaksi Belum Masuk Saldo"
            items={tx.belum}
            page={pTBelum}
            pageParam="tbelum"
            baseParams={baseFor("tbelum")}
            empty="Tidak ada transaksi yang menunggu dimasukkan ke saldo."
            withPost
          />
          <TxSection
            id="tx-sudah"
            tone="emerald"
            title={`Transaksi Sudah Masuk Saldo · ${monthLabel(month)}`}
            items={tx.sudah}
            page={pTSudah}
            pageParam="tsudah"
            baseParams={baseFor("tsudah")}
            empty={`Belum ada transaksi yang dimasukkan ke saldo pada ${monthLabel(month)}.`}
          />
        </>
      )}

      <section aria-labelledby="t-sudah" className="space-y-3">
        <h2 id="t-sudah" className="text-lg font-bold text-emerald-800">Sudah Memenuhi Komitmen ({sudah.length})</h2>
        <Card className="overflow-x-auto !p-0">
          {sudah.length === 0 ? (
            <div className="p-4"><EmptyState title="Belum ada" description={`Belum ada donatur tetap yang lunas pada ${monthLabel(month)}.`} /></div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr><th className={th}>Nama</th><th className={`${th} text-right`}>Komitmen (Rp)</th><th className={`${th} text-right`}>Lunas</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sudah.slice((pSudah - 1) * PAGE_SIZE, pSudah * PAGE_SIZE).map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className={td}>
                      <Link href={`/admin/donatur/${r.userId}`} className="block font-semibold leading-tight text-brand-800 hover:underline">{r.name}</Link>
                      <span className="block text-xs leading-tight text-slate-500">{shortSchedule(r)}</span>
                    </td>
                    <td className={`${td} whitespace-nowrap text-right font-semibold tabular-nums`}>{num(r.paid || r.amount)}</td>
                    <td className={`${td} whitespace-nowrap text-right text-slate-600`}>{r.paidOn ? shortDate(r.paidOn.slice(0, 10)) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Pagination page={pSudah} pageSize={PAGE_SIZE} total={sudah.length} basePath="/admin/status-donatur" pageParam="sudah" baseParams={baseFor("sudah")} />
      </section>

      <section aria-labelledby="t-belum" className="space-y-3">
        <h2 id="t-belum" className="text-lg font-bold text-red-800">Belum Memenuhi Komitmen ({belum.length})</h2>
        <Card className="overflow-x-auto !p-0">
          {belum.length === 0 ? (
            <div className="p-4"><EmptyState title="Semua sudah lunas" description="Alhamdulillah, tidak ada komitmen yang tertunda." /></div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr><th className={th}>Nama</th><th className={`${th} text-right`}>Komitmen (Rp)</th><th className={`${th} text-right`}>Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {belum.slice((pBelum - 1) * PAGE_SIZE, pBelum * PAGE_SIZE).map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className={td}>
                      <Link href={`/admin/donatur/${r.userId}`} className="block font-semibold leading-tight text-brand-800 hover:underline">{r.name}</Link>
                      <span className="block text-xs leading-tight text-slate-500">{shortSchedule(r)}{r.dueDate ? ` · tempo ${shortDate(r.dueDate)}` : ""}</span>
                    </td>
                    <td className={`${td} whitespace-nowrap text-right font-semibold tabular-nums`}>{num(r.amount)}</td>
                    <td className={`${td} text-right`}>
                      {r.state === "pending" && <Badge tone="danger" className="px-2 py-0 text-[0.7rem]">Belum Bayar</Badge>}
                      {r.state === "waiting" && <Badge tone="info" className="px-2 py-0 text-[0.7rem]">Dicek</Badge>}
                      {r.state === "not_due" && <Badge tone="neutral" className="px-2 py-0 text-[0.7rem]">Belum Tempo</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Pagination page={pBelum} pageSize={PAGE_SIZE} total={belum.length} basePath="/admin/status-donatur" pageParam="belum" baseParams={baseFor("belum")} />
      </section>
    </div>
  );
}

function TxSection({ id, tone, title, items, page, pageParam, baseParams, empty, withPost = false }: {
  id: string;
  tone: "amber" | "emerald";
  title: string;
  items: DonorTxItem[];
  page: number;
  pageParam: string;
  baseParams: Record<string, string | undefined>;
  empty: string;
  withPost?: boolean;
}) {
  const th = "px-3 py-2 text-left text-xs font-bold text-slate-600";
  const td = "px-3 py-2";
  const total = items.reduce((t, i) => t + i.amount, 0);
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className={`text-lg font-bold ${tone === "amber" ? "text-amber-800" : "text-emerald-800"}`}>
          {title} ({items.length}){items.length > 0 && <span className="ml-2 text-sm font-semibold text-slate-600">Total {formatRupiah(total)}</span>}
        </h2>
        {withPost && items.length > 0 && (
          <ActionForm action={postToBalanceAction}>
            <ConfirmButton
              label="Masukkan Semua ke Saldo"
              size="sm"
              title="Masukkan semua ke saldo?"
              message={<p>{items.length} transaksi senilai <b>{formatRupiah(total)}</b> akan dicatat sebagai pemasukan dan menambah saldo kas.</p>}
              confirmLabel="Ya, Masukkan Semua"
            />
          </ActionForm>
        )}
      </div>
      <Card className="overflow-x-auto !p-0">
        {items.length === 0 ? (
          <div className="p-4"><EmptyState title="Kosong" description={empty} /></div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className={th}>Donatur</th>
                <th className={`${th} text-right`}>Nominal (Rp)</th>
                <th className={`${th} text-right`}>{withPost ? "Aksi" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((i) => (
                <tr key={`${i.kind}-${i.id}`} className="align-top">
                  <td className={td}>
                    <Link href={`/admin/donatur/${i.userId}`} className="block font-semibold leading-tight text-brand-800 hover:underline">{i.name}</Link>
                    <span className="block text-xs leading-tight text-slate-500">
                      {i.label} · {ACCOUNT_LABEL[i.account] ?? i.account}
                      {i.paidOn ? ` · ${shortDate(i.paidOn)}` : ""}
                      {i.sender ? ` · pengirim: ${i.sender}` : ""}
                      {i.adminRecorded ? " · input admin" : ""}
                    </span>
                  </td>
                  <td className={`${td} whitespace-nowrap text-right font-semibold tabular-nums`}>{num(i.amount)}</td>
                  <td className={`${td} text-right`}>
                    {i.posted ? (
                      <Badge tone="success" className="px-2 py-0 text-[0.7rem]">Sudah Masuk Saldo</Badge>
                    ) : (
                      <ActionForm action={postToBalanceAction}>
                        <input type="hidden" name="kind" value={i.kind} />
                        <input type="hidden" name="id" value={i.id} />
                        <ConfirmButton
                          label="Masukkan ke Saldo"
                          size="sm"
                          variant="secondary"
                          title="Masukkan ke saldo?"
                          message={<p><b>{i.name}</b> · {formatRupiah(i.amount)} akan dicatat sebagai pemasukan ke {ACCOUNT_LABEL[i.account] ?? i.account}.</p>}
                          confirmLabel="Ya, Masukkan"
                        />
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Pagination page={page} pageSize={PAGE_SIZE} total={items.length} basePath="/admin/status-donatur" pageParam={pageParam} baseParams={baseParams} />
    </section>
  );
}
