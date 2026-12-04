import Link from "next/link";
import { CalendarClock, Hourglass } from "lucide-react";
import { Card, PageHeader } from "@/components/ui/card";
import { PeriodStatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { PaymentInfo } from "@/components/public/payment-info";
import { OffScheduleForm } from "@/components/donor/offschedule-form";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDonorData } from "@/lib/queries/donor";
import { getSiteSettings } from "@/lib/queries/public";
import { formatDate, formatPeriodKey, formatRupiah } from "@/lib/format";
import { jakartaToday, shiftIsoDate } from "@/lib/schedule";

export const metadata = { title: "Setor Donasi di Luar Jadwal" };

export default async function OffSchedulePage({ searchParams }: { searchParams: Promise<{ terkirim?: string }> }) {
  const { terkirim } = await searchParams;
  const user = await requireUser("/akun/setor");
  const supabase = await createClient();
  const today = jakartaToday();
  const [{ subscription, periods }, settings, { data: options }] = await Promise.all([
    getDonorData(user.id),
    getSiteSettings(),
    supabase.rpc("get_offschedule_options", { p_limit: 12 }),
  ]);
  const active = subscription?.status === "active";
  const overdue = periods.filter((p) => p.status === "pending" || p.status === "unpaid");
  const waitingAdvance = periods.filter((p) => p.status === "awaiting_verification" && p.due_date > today);

  return (
    <div className="space-y-6">
      {terkirim && (
        <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-base text-emerald-900">
          ✅ <b>Terima kasih!</b> Setoran Anda sudah kami terima dan akan diverifikasi pengurus. Jazakumullahu khairan.
        </div>
      )}
      <PageHeader
        title="Setor Donasi di Luar Jadwal"
        description="Tidak harus menunggu tanggal jatuh tempo. Setor lebih awal, bayar di muka beberapa periode sekaligus, atau catat tanggal setor yang berbeda dari jadwal."
      />

      {overdue.length > 0 && (
        <Card className="border border-amber-300 bg-amber-50">
          <p className="font-semibold text-amber-900">
            Anda punya {overdue.length} tagihan yang sudah terbit ({overdue.map((p) => formatPeriodKey(p.period_key)).join(", ")}).
          </p>
          <p className="text-amber-900">Untuk tagihan yang sudah terbit, gunakan tombol &quot;Saya Sudah Bayar&quot; di Beranda. Tanggal setor juga dapat diisi di sana.</p>
          <LinkButton href="/akun" variant="secondary" className="mt-3">Buka Tagihan di Beranda</LinkButton>
        </Card>
      )}

      {!subscription || !active ? (
        <Card>
          <p className="text-base text-slate-800">
            {subscription ? "Donasi rutin Anda sedang dijeda/dihentikan." : "Anda belum terdaftar sebagai donatur tetap."} Aktifkan donasi rutin dulu agar setoran dapat dicatat pada periodenya.
          </p>
          <LinkButton href="/akun/donasi" size="lg" className="mt-3">Atur Donasi Rutin</LinkButton>
          <p className="mt-4 text-slate-600">
            Ingin berdonasi tanpa jadwal? Gunakan <Link href="/akun/donasi-lain" className="font-semibold text-brand-800 underline underline-offset-4">Shodaqoh / Donasi Lain</Link>.
          </p>
        </Card>
      ) : (
        <>
          <PaymentInfo text={settings.payment_info} />
          <Link href="/akun/cara-berdonasi" className="inline-block font-semibold text-brand-800 underline underline-offset-4">
            Lihat QRIS &amp; nomor rekening →
          </Link>
          <Card>
            <p className="mb-4 flex items-center gap-2 text-slate-700">
              <CalendarClock className="size-4 text-brand-700" aria-hidden />
              Donasi rutin Anda: <b>{formatRupiah(subscription.amount)}</b> per {subscription.frequency === "weekly" ? "pekan" : "bulan"}
            </p>
            {options?.length ? (
              <OffScheduleForm
                options={options.map((o) => ({ period_key: o.period_key, due_date: o.due_date }))}
                amount={Number(subscription.amount)}
                unit={subscription.frequency === "weekly" ? "pekan" : "bulan"}
                today={today}
                minDate={shiftIsoDate(today, -31)}
              />
            ) : (
              <p className="text-slate-600">Tidak ada periode yang bisa disetor saat ini.</p>
            )}
          </Card>
        </>
      )}

      {waitingAdvance.length > 0 && (
        <Card className="border-sky-300 bg-sky-50">
          <h2 className="flex items-center gap-2 text-base font-bold text-sky-900">
            <Hourglass className="size-4" aria-hidden /> Setoran Saya yang Menunggu Verifikasi
          </h2>
          <ul className="mt-2 space-y-2">
            {waitingAdvance.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {formatPeriodKey(p.period_key)} (jatuh tempo {formatDate(p.due_date, { short: true })}) — <b>{formatRupiah(p.paid_amount ?? p.amount)}</b>
                </span>
                <PeriodStatusBadge status={p.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
