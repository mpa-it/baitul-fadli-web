import { Card, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { SubscriptionBadge } from "@/components/ui/badge";
import { SubscriptionForm } from "@/components/donor/subscription-form";
import { requireUser } from "@/lib/auth";
import { DONATION_INFO, programStarted } from "@/lib/donation-info";
import { jakartaToday } from "@/lib/schedule";
import { getDonorData } from "@/lib/queries/donor";

export const metadata = { title: "Atur Infaq" };

export default async function DonationSettingsPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser("/akun/donasi");
  const { subscription } = await getDonorData(user.id);
  const { welcome } = await searchParams;

  return (
    <div className="space-y-6">
      {welcome && (
        <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-base text-emerald-900">
          Akun Anda berhasil dibuat. Silakan atur nominal dan jadwal infaq di bawah ini.
        </div>
      )}
      {!programStarted(jakartaToday()) && (
        <p role="note" className="rounded-xl border border-sky-300 bg-sky-50 p-4 text-sky-900">
          Program infaq rutin dimulai <b>{DONATION_INFO.startLabel}</b>. Komitmen dan pengingat pertama akan dikirim mulai tanggal tersebut.
        </p>
      )}
      <PageHeader
        title={subscription ? "Pengaturan Infaq Rutin" : "Daftar Penyumbang Tetap"}
        description="Tentukan nominal dan jadwal. Anda dapat mengubahnya kapan saja."
        action={subscription && <SubscriptionBadge status={subscription.status} />}
      />
      <Card>
        <SubscriptionForm
          initial={
            subscription
              ? {
                  amount: Number(subscription.amount),
                  frequency: subscription.frequency,
                  day_of_week: subscription.day_of_week,
                  day_of_month: subscription.day_of_month,
                }
              : null
          }
        />
      </Card>

      {subscription && (
        <Card className="border border-brand-200 bg-brand-50">
          <h2 className="text-base font-bold">Setor Infaq di Luar Jadwal</h2>
          <p className="mt-1 text-slate-700">Ingin menyetor sebelum jatuh tempo, terlambat, atau bayar beberapa bulan sekaligus?</p>
          <LinkButton href="/akun/konfirmasi?jenis=muka" size="lg" className="mt-3">Setor Sekarang</LinkButton>
        </Card>
      )}
    </div>
  );
}
