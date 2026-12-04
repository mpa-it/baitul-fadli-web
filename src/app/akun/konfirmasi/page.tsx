import Link from "next/link";
import { Hourglass, Settings2 } from "lucide-react";
import { Card, PageHeader } from "@/components/ui/card";
import { Badge, PeriodStatusBadge } from "@/components/ui/badge";
import { PaymentInfo } from "@/components/public/payment-info";
import { TransferConfirmForm } from "@/components/donor/transfer-confirm-form";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDonorData } from "@/lib/queries/donor";
import { getSiteSettings } from "@/lib/queries/public";
import { formatDate, formatPeriodKey, formatRupiah } from "@/lib/format";
import { jakartaToday, shiftIsoDate } from "@/lib/schedule";

export const metadata = { title: "Konfirmasi Transfer" };

export default async function TransferConfirmPage({ searchParams }: { searchParams: Promise<{ terkirim?: string; jenis?: string }> }) {
  const { terkirim, jenis } = await searchParams;
  const user = await requireUser("/akun/konfirmasi");
  const supabase = await createClient();
  const today = jakartaToday();
  const [{ subscription, periods }, settings, { data: options }, { data: categories }, { data: voluntary }] = await Promise.all([
    getDonorData(user.id),
    getSiteSettings(),
    supabase.rpc("get_offschedule_options", { p_limit: 12 }),
    supabase.from("categories").select("id, name").eq("type", "income").eq("is_active", true).eq("donor_selectable", true).order("sort_order").order("name"),
    supabase
      .from("voluntary_donations")
      .select("id, amount, created_at, categories(name)")
      .eq("user_id", user.id)
      .eq("status", "awaiting_verification")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  const active = subscription?.status === "active";
  const bills = periods
    .filter((p) => p.status === "pending" || p.status === "unpaid")
    .map((p) => ({ id: p.id, period_key: p.period_key, due_date: p.due_date, amount: Number(p.amount) }));
  const advance =
    active && options?.length
      ? {
          options: options.map((o) => ({ period_key: o.period_key, due_date: o.due_date })),
          amount: Number(subscription.amount),
          unit: (subscription.frequency === "weekly" ? "pekan" : "bulan") as "bulan" | "pekan",
        }
      : null;
  const waitingPeriods = periods.filter((p) => p.status === "awaiting_verification");

  return (
    <div className="space-y-6">
      {terkirim && (
        <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-base text-emerald-900">
          ✅ <b>Terima kasih!</b> Konfirmasi Anda sudah kami terima. Pengurus akan memeriksa dan memverifikasinya di aplikasi. Jazakumullahu khairan.
        </div>
      )}
      <PageHeader
        title="Konfirmasi Transfer"
        description="Sudah transfer atau menyerahkan infaq? Laporkan di sini: pilih untuk apa, isi tanggalnya, lalu kirim. Pengurus akan mengecek dan memverifikasinya."
      />

      <PaymentInfo text={settings.payment_info} />
      <Link href="/akun/cara-berdonasi" className="inline-block font-semibold text-brand-800 underline underline-offset-4">
        Lihat QRIS &amp; nomor rekening →
      </Link>

      <Card>
        <TransferConfirmForm
          bills={bills}
          advance={advance}
          categories={categories ?? []}
          today={today}
          minDate={shiftIsoDate(today, -31)}
          initialKind={jenis}
        />
        {!subscription && (
          <p className="mt-4 text-slate-600">
            Ingin berinfaq rutin? <Link href="/akun/donasi" className="font-semibold text-brand-800 underline underline-offset-4">Atur infaq rutin</Link> agar kami mengingatkan Anda.
          </p>
        )}
      </Card>

      {(waitingPeriods.length > 0 || (voluntary?.length ?? 0) > 0) && (
        <Card className="border-sky-300 bg-sky-50">
          <h2 className="flex items-center gap-2 text-base font-bold text-sky-900">
            <Hourglass className="size-4" aria-hidden /> Menunggu Verifikasi Pengurus
          </h2>
          <ul className="mt-2 space-y-2">
            {waitingPeriods.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {formatPeriodKey(p.period_key)} — <b>{formatRupiah(p.paid_amount ?? p.amount)}</b>
                  {p.paid_on ? <span className="text-sm text-slate-600"> · setor {formatDate(p.paid_on, { short: true })}</span> : null}
                </span>
                <PeriodStatusBadge status={p.status} />
              </li>
            ))}
            {voluntary?.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {v.categories?.name} — <b>{formatRupiah(v.amount)}</b>
                </span>
                <Badge tone="warning">Menunggu Verifikasi</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Settings2 className="size-4 text-brand-700" aria-hidden /> Pengaturan infaq rutin
          </h2>
          <p className="text-slate-600">{subscription ? "Ubah nominal atau jadwal infaq rutin Anda." : "Atur nominal dan jadwal infaq rutin Anda."}</p>
        </div>
        <Link href="/akun/donasi" className="font-semibold text-brand-800 underline underline-offset-4">
          Buka pengaturan →
        </Link>
      </Card>
    </div>
  );
}
