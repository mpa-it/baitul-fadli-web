"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { submitTransferConfirmationAction } from "@/lib/actions/donor";
import { ACCOUNTS } from "@/lib/accounts";
import { cn } from "@/lib/cn";
import { formatDate, formatPeriodKey, formatRupiah } from "@/lib/format";

type Kind = "bill" | "advance" | "other";
export type OpenBill = { id: string; period_key: string; due_date: string; amount: number };
export type AdvanceOption = { period_key: string; due_date: string };

const METHOD_LABEL: Record<string, [string, string]> = {
  bsi: ["Transfer Bank BSI", "Transfer ke rekening Bank BSI masjid"],
  cash: ["Tunai", "Diserahkan langsung kepada pengurus"],
};
const PRESETS = [50_000, 100_000, 200_000, 500_000];
const card =
  "flex min-h-12 flex-col justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700 peer-checked:border-brand-700 peer-checked:bg-brand-50 peer-checked:text-brand-800 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600";
const legend = "mb-2 text-base font-semibold text-slate-800";

function MoneyInput({ raw, setRaw, label }: { raw: string; setRaw: (v: string) => void; label: string }) {
  return (
    <div className="relative mt-3">
      <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center font-semibold text-slate-500">Rp</span>
      <input
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        placeholder="Contoh: 250.000"
        value={raw}
        onChange={(e) => {
          const d = e.target.value.replace(/[^0-9]/g, "");
          setRaw(d ? Number(d).toLocaleString("id-ID") : "");
        }}
        className="block min-h-12 w-full rounded-xl border border-slate-300 bg-white pl-12 pr-3 text-lg font-bold tabular-nums"
      />
    </div>
  );
}

export function TransferConfirmForm({
  bills,
  advance,
  categories,
  today,
  minDate,
  initialKind,
}: {
  bills: OpenBill[];
  advance: { options: AdvanceOption[]; amount: number; unit: "bulan" | "pekan" } | null;
  categories: Array<{ id: string; name: string }>;
  today: string;
  minDate: string;
  initialKind?: string;
}) {
  const kinds: Array<{ id: Kind; title: string; hint: string }> = [];
  if (bills.length) kinds.push({ id: "bill", title: "Komitmen infaq rutin", hint: `${bills.length} komitmen menunggu dibayar` });
  if (advance?.options.length) kinds.push({ id: "advance", title: "Bayar lebih awal / di muka", hint: "Sebelum jatuh tempo, atau beberapa periode sekaligus" });
  if (categories.length) kinds.push({ id: "other", title: "Shodaqoh / infaq lain", hint: "Di luar infaq rutin, kapan saja" });

  const first = kinds.find((k) => k.id === (initialKind === "muka" ? "advance" : initialKind === "lain" ? "other" : initialKind === "komitmen" ? "bill" : "")) ?? kinds[0];
  const [kind, setKind] = useState<Kind | undefined>(first?.id);
  const [billId, setBillId] = useState(bills[0]?.id ?? "");
  const bill = bills.find((b) => b.id === billId) ?? bills[0];
  const [n, setN] = useState(1);
  const [raw, setRaw] = useState(bill ? Number(bill.amount).toLocaleString("id-ID") : "");
  const [preset, setPreset] = useState<number | "other">(100_000);
  const [rawOther, setRawOther] = useState("");

  if (!kinds.length || !kind) {
    return <p className="text-slate-600">Belum ada jenis yang bisa dikonfirmasi. Silakan atur infaq rutin Anda atau hubungi pengurus masjid.</p>;
  }

  const num = (s: string) => Number(s.replace(/[^0-9]/g, "") || 0);
  const amount =
    kind === "bill" ? num(raw) : kind === "advance" ? (advance?.amount ?? 0) * n : preset === "other" ? num(rawOther) : preset;
  const invalid = amount < 1000 || amount > 1_000_000_000;
  const choices = [1, 2, 3, 6, 12].filter((c) => c <= (advance?.options.length ?? 0));
  const diff = kind === "bill" && bill ? num(raw) - Number(bill.amount) : 0;

  return (
    <ActionForm action={submitTransferConfirmationAction} className="space-y-7">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="amount" value={kind === "advance" ? "" : amount || ""} />

      <fieldset>
        <legend className={legend}>1. Transfer untuk apa? *</legend>
        <div className="space-y-2">
          {kinds.map((k) => (
            <label key={k.id} className="block cursor-pointer">
              <input type="radio" name="_kind" checked={kind === k.id} onChange={() => setKind(k.id)} className="peer sr-only" />
              <span className={card}>
                {k.title}
                <span className="text-sm font-normal text-slate-600">{k.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "bill" && bill && (
        <fieldset className="space-y-3">
          <legend className={legend}>2. Komitmen yang dibayar</legend>
          <input type="hidden" name="period_id" value={bill.id} />
          {bills.length > 1 && (
            <div className="space-y-2">
              {bills.map((b) => (
                <label key={b.id} className="block cursor-pointer">
                  <input
                    type="radio"
                    name="_bill"
                    checked={billId === b.id}
                    onChange={() => {
                      setBillId(b.id);
                      setRaw(Number(b.amount).toLocaleString("id-ID"));
                    }}
                    className="peer sr-only"
                  />
                  <span className={card}>
                    {formatPeriodKey(b.period_key)}
                    <span className="text-sm font-normal text-slate-600">
                      {formatRupiah(b.amount)} · jatuh tempo {formatDate(b.due_date, { short: true })}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <p className="text-slate-700">
            Komitmen <b>{formatPeriodKey(bill.period_key)}</b>: <b>{formatRupiah(bill.amount)}</b>. Ubah jumlah di bawah bila yang Anda berikan berbeda.
          </p>
          <MoneyInput raw={raw} setRaw={setRaw} label="Jumlah yang ditransfer" />
          {num(raw) > 0 && num(raw) < 1000 && <p className="text-red-700">Minimal Rp 1.000.</p>}
          {diff > 0 && num(raw) >= 1000 && <p className="rounded-xl bg-emerald-50 p-3 text-emerald-900">Lebih {formatRupiah(diff)} dari komitmen. Jazakumullahu khairan, seluruhnya dicatat sebagai infaq Anda.</p>}
          {diff < 0 && num(raw) >= 1000 && <p className="rounded-xl bg-amber-50 p-3 text-amber-900">Kurang {formatRupiah(-diff)} dari komitmen. Tidak apa-apa, pengurus mencatat sesuai jumlah Anda.</p>}
        </fieldset>
      )}

      {kind === "advance" && advance && (
        <fieldset>
          <legend className={legend}>2. Untuk berapa {advance.unit}?</legend>
          <input type="hidden" name="periods" value={n} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {choices.map((c) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name="_n" checked={n === c} onChange={() => setN(c)} className="peer sr-only" />
                <span className={cn(card, "items-center text-center")}>
                  {c} {advance.unit}
                  <span className="text-sm font-semibold tabular-nums text-slate-600">{formatRupiah(advance.amount * c)}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-3 rounded-xl bg-slate-50 p-4">
            <p className="font-semibold text-slate-800">Yang akan tercatat:</p>
            <ul className="mt-1 space-y-1">
              {advance.options.slice(0, n).map((o) => (
                <li key={o.period_key} className="flex justify-between gap-3">
                  <span>{formatPeriodKey(o.period_key)} <span className="text-sm text-slate-600">(jatuh tempo {formatDate(o.due_date, { short: true })})</span></span>
                  <span className="font-semibold tabular-nums">{formatRupiah(advance.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-lg font-extrabold">
              <span>Total transfer</span>
              <span className="tabular-nums text-brand-800">{formatRupiah(advance.amount * n)}</span>
            </p>
          </div>
        </fieldset>
      )}

      {kind === "other" && (
        <>
          <fieldset>
            <legend className={legend}>2. Jenis infaq / shodaqoh *</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((c, i) => (
                <label key={c.id} className="cursor-pointer">
                  <input type="radio" name="category_id" value={c.id} defaultChecked={i === 0} className="peer sr-only" required />
                  <span className={card}>{c.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className={legend}>Jumlah *</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {PRESETS.map((p) => (
                <label key={p} className="cursor-pointer">
                  <input type="radio" name="_preset" checked={preset === p} onChange={() => setPreset(p)} className="peer sr-only" />
                  <span className={cn(card, "items-center text-center tabular-nums")}>{formatRupiah(p)}</span>
                </label>
              ))}
              <label className="cursor-pointer">
                <input type="radio" name="_preset" checked={preset === "other"} onChange={() => setPreset("other")} className="peer sr-only" />
                <span className={cn(card, "items-center text-center")}>Jumlah lain</span>
              </label>
            </div>
            {preset === "other" && <MoneyInput raw={rawOther} setRaw={setRawOther} label="Jumlah infaq" />}
            {preset === "other" && num(rawOther) > 0 && num(rawOther) < 1000 && <p className="mt-2 text-red-700">Minimal Rp 1.000.</p>}
          </fieldset>
        </>
      )}

      <fieldset>
        <legend className={legend}>3. Cara pembayaran *</legend>
        <div className="space-y-2">
          {ACCOUNTS.map((a) => (
            <label key={a.id} className="block cursor-pointer">
              <input type="radio" name="account" value={a.id} defaultChecked={a.id === "bsi"} className="peer sr-only" />
              <span className={card}>
                {METHOD_LABEL[a.id][0]}
                <span className="text-sm font-normal text-slate-600">{METHOD_LABEL[a.id][1]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <TextField
        label="4. Tanggal transfer / setor"
        name="paid_on"
        type="date"
        defaultValue={today}
        min={minDate}
        max={today}
        hint="Isi tanggal Anda benar-benar mentransfer atau menyerahkan infaq. Pengurus mencatatnya pada tanggal ini."
      />
      <TextAreaField label="Catatan untuk pengurus (opsional)" name="note" rows={2} maxLength={300} placeholder="Contoh: Transfer a.n. Ahmad dari BCA, atau titip ke Pak Rifqi" />

      <SubmitButton size="lg" className="w-full sm:w-auto" pendingText="Mengirim…" disabled={invalid}>
        Kirim Konfirmasi {amount >= 1000 ? formatRupiah(amount) : ""}
      </SubmitButton>
    </ActionForm>
  );
}
