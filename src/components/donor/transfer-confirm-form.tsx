"use client";

import { ActionForm, MoneyField, SubmitButton, TextField } from "@/components/ui/form";
import { submitTransferConfirmationAction } from "@/lib/actions/donor";

/** Konfirmasi transfer sederhana: hanya tanggal, nominal, dan keterangan. Jenis & akun ditentukan otomatis; pengurus menyesuaikan saat verifikasi. */
export function TransferConfirmForm({ today, minDate, defaultAmount }: { today: string; minDate: string; defaultAmount?: number }) {
  return (
    <ActionForm action={submitTransferConfirmationAction} className="space-y-5">
      <TextField label="Tanggal Transfer" name="paid_on" type="date" required defaultValue={today} min={minDate} max={today} />
      <MoneyField label="Nominal" name="amount" required defaultValue={defaultAmount} placeholder="Contoh: 250.000" />
      <TextField
        label="Keterangan"
        name="note"
        maxLength={300}
        placeholder="Contoh: infaq Desember, transfer a.n. Ahmad dari BCA"
        hint="Opsional. Tulis nama pengirim atau untuk apa infaq ini, agar pengurus mudah mencocokkan."
      />
      <SubmitButton size="lg" className="w-full sm:w-auto" pendingText="Mengirim…">
        Kirim Konfirmasi
      </SubmitButton>
    </ActionForm>
  );
}
