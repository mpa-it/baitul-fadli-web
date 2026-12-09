"use client";

import { Plus } from "lucide-react";
import { ActionForm, CheckboxField, MoneyField, SelectField, SubmitButton, TextField } from "@/components/ui/form";
import { ACCOUNTS } from "@/lib/accounts";
import { recordDonorTransactionAction } from "@/lib/actions/admin-donors";

type Option = { value: string; label: string };

/** Catat setoran donatur dari mutasi bank/tunai. Berstatus "Belum Masuk Saldo" sampai admin menekan "Masukkan ke Saldo". */
export function DonorTransactionForm({ donors, categories, today }: { donors: Option[]; categories: Option[]; today: string }) {
  return (
    <details className="group rounded-2xl border border-slate-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 text-lg font-bold text-brand-900 marker:hidden">
        <Plus className="size-5 text-brand-700 transition-transform group-open:rotate-45" aria-hidden />
        Catat Transaksi Donatur dari Mutasi
      </summary>
      <div className="space-y-4 border-t border-slate-200 p-4">
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          Gunakan jika donatur sudah transfer/menyetor dan dananya terlihat di rekening BSI atau kas, tetapi belum dilaporkan di aplikasi.
          Transaksi <b>tidak otomatis menambah saldo</b>: statusnya &quot;Belum Masuk Saldo&quot; sampai Bapak/Ibu menekan tombol <b>Masukkan ke Saldo</b>.
        </p>
        <ActionForm action={recordDonorTransactionAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <SelectField label="Donatur" name="user_id" required placeholder="Pilih donatur…" options={donors} />
          </div>
          <MoneyField label="Nominal Masuk" name="amount" required placeholder="Contoh: 250.000" />
          <TextField label="Tanggal Masuk" name="paid_on" type="date" required defaultValue={today} max={today} />
          <SelectField label="Kategori Pemasukan" name="category_id" required placeholder="Pilih kategori…" options={categories} />
          <SelectField
            label="Masuk ke Akun"
            name="account"
            required
            defaultValue="bsi"
            options={ACCOUNTS.map((a) => ({ value: a.id, label: a.label }))}
          />
          <TextField label="Nama Pengirim di Mutasi" name="sender_name" maxLength={120} placeholder="Nama di mutasi bank" />
          <TextField label="Catatan Admin" name="note" maxLength={300} placeholder="Contoh: input admin karena donatur belum konfirmasi" />
          <div className="sm:col-span-2">
            <CheckboxField name="post" label="Langsung masukkan ke saldo" hint="Biarkan kosong agar dicek dulu; masukkan ke saldo nanti lewat tabel di bawah." />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton size="lg" className="w-full" pendingText="Menyimpan…">Simpan Transaksi</SubmitButton>
          </div>
        </ActionForm>
      </div>
    </details>
  );
}
