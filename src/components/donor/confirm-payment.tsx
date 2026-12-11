"use client";

import { ActionForm, ConfirmButton, MoneyField, TextField } from "@/components/ui/form";
import { confirmPaymentAction } from "@/lib/actions/donor";
import { formatPeriodKey, formatRupiah } from "@/lib/format";

/** Konfirmasi pembayaran komitmen: hanya tanggal, nominal, dan keterangan. */
export function ConfirmPaymentForm({ periodId, periodKey, amount, today, minDate }: { periodId: string; periodKey: string; amount: number; today: string; minDate: string }) {
  return (
    <ActionForm action={confirmPaymentAction}>
      <input type="hidden" name="period_id" value={periodId} />
      <input type="hidden" name="account" value="bsi" />
      <ConfirmButton
        label="Saya Sudah Bayar"
        size="lg"
        className="w-full sm:w-auto"
        title="Konfirmasi Pembayaran"
        message={
          <p>
            Komitmen periode <b>{formatPeriodKey(periodKey)}</b>: <b>{formatRupiah(amount)}</b>. Isi nominal yang sebenarnya Anda berikan.
            Pengurus akan memeriksa dan memverifikasinya.
          </p>
        }
        confirmLabel="Kirim Konfirmasi"
      >
        <div className="space-y-4">
          <TextField label="Tanggal Transfer" name="paid_on" type="date" required defaultValue={today} min={minDate} max={today} />
          <MoneyField label="Nominal" name="amount" required defaultValue={amount} />
          <TextField label="Keterangan" name="note" maxLength={300} placeholder="Opsional, contoh: transfer a.n. Ahmad" />
        </div>
      </ConfirmButton>
    </ActionForm>
  );
}
