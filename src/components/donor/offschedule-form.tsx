"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { submitOffSchedulePaymentAction } from "@/lib/actions/donor";
import { ACCOUNTS } from "@/lib/accounts";
import { cn } from "@/lib/cn";
import { formatDate, formatPeriodKey, formatRupiah } from "@/lib/format";

const METHOD_LABEL: Record<string, [string, string]> = {
  bsi: ["Transfer Bank BSI", "Transfer ke rekening Bank BSI masjid"],
  cash: ["Tunai", "Diserahkan langsung kepada pengurus"],
};
const radioCard =
  "flex min-h-12 flex-col items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-bold text-slate-700 peer-checked:border-brand-700 peer-checked:bg-brand-50 peer-checked:text-brand-800 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600";

export type OffScheduleOption = { period_key: string; due_date: string };

export function OffScheduleForm({
  options,
  amount,
  unit,
  today,
  minDate,
}: {
  options: OffScheduleOption[];
  amount: number;
  unit: "bulan" | "pekan";
  today: string;
  minDate: string;
}) {
  const choices = [1, 2, 3, 6, 12].filter((n) => n <= options.length);
  const [n, setN] = useState(1);
  const covered = options.slice(0, n);
  const total = amount * n;

  return (
    <ActionForm action={submitOffSchedulePaymentAction} className="space-y-6">
      <input type="hidden" name="periods" value={n} />

      <fieldset>
        <legend className="mb-2 text-base font-semibold text-slate-800">Setor untuk berapa {unit}? *</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {choices.map((c) => (
            <label key={c} className="cursor-pointer">
              <input type="radio" name="_n" checked={n === c} onChange={() => setN(c)} className="peer sr-only" />
              <span className={radioCard}>
                {c} {unit}
                <span className="text-sm font-semibold tabular-nums text-slate-600">{formatRupiah(amount * c)}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="mt-3 rounded-xl bg-slate-50 p-4">
          <p className="font-semibold text-slate-800">Yang akan tercatat:</p>
          <ul className="mt-1 space-y-1">
            {covered.map((o) => (
              <li key={o.period_key} className="flex justify-between gap-3">
                <span>{formatPeriodKey(o.period_key)} <span className="text-sm text-slate-600">(jatuh tempo {formatDate(o.due_date, { short: true })})</span></span>
                <span className="font-semibold tabular-nums">{formatRupiah(amount)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-lg font-extrabold">
            <span>Total setoran</span>
            <span className="tabular-nums text-brand-800">{formatRupiah(total)}</span>
          </p>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-base font-semibold text-slate-800">Cara pembayaran *</legend>
        <div className="space-y-2">
          {ACCOUNTS.map((a) => (
            <label key={a.id} className="block cursor-pointer">
              <input type="radio" name="account" value={a.id} defaultChecked={a.id === "bsi"} className="peer sr-only" />
              <span className={cn(radioCard, "items-start text-left")}>
                {METHOD_LABEL[a.id][0]}
                <span className="text-sm font-normal text-slate-600">{METHOD_LABEL[a.id][1]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <TextField
        label="Tanggal setor"
        name="paid_on"
        type="date"
        defaultValue={today}
        min={minDate}
        max={today}
        hint="Isi tanggal Anda benar-benar menyetor. Pengurus mencatatnya pada tanggal ini di laporan keuangan."
      />
      <TextAreaField label="Catatan (opsional)" name="note" rows={2} maxLength={300} placeholder="Contoh: Dititipkan ke Pak Rifqi, setor 3 bulan sekaligus" />

      <SubmitButton size="lg" pendingText="Mengirim…">
        Kirim Setoran {formatRupiah(total)}
      </SubmitButton>
    </ActionForm>
  );
}
