import Link from "next/link";
import { Landmark } from "lucide-react";
import { ActionForm, ConfirmButton } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { postToBalanceAction } from "@/lib/actions/admin-donors";
import { ACCOUNT_LABEL } from "@/lib/accounts";
import { formatDate, formatRupiah } from "@/lib/format";
import type { UnpostedItem } from "@/lib/queries/posting";

/** Donasi yang sudah diverifikasi tetapi belum masuk saldo kas; admin memasukkannya setelah dana benar-benar diterima. */
export function UnpostedPanel({ items }: { items: UnpostedItem[] }) {
  if (!items.length) return null;
  const total = items.reduce((s, i) => s + i.amount, 0);
  return (
    <section aria-labelledby="belum-saldo" className="space-y-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="belum-saldo" className="flex items-center gap-2 text-lg font-bold text-amber-950">
            <Landmark className="size-5" aria-hidden /> Terverifikasi, Belum Masuk Saldo ({items.length})
          </h2>
          <p className="text-amber-950">
            Total <b className="tabular-nums">{formatRupiah(total)}</b>. Dana ini belum menambah saldo kas dan belum tampil di laporan sampai Bapak/Ibu menekan &quot;Masukkan ke Saldo&quot;.
          </p>
        </div>
        <ActionForm action={postToBalanceAction}>
          <ConfirmButton
            label="Masukkan Semua ke Saldo"
            size="sm"
            title="Masukkan semua ke saldo?"
            message={<p>{items.length} donasi senilai <b>{formatRupiah(total)}</b> akan dicatat sebagai pemasukan dan menambah saldo kas.</p>}
            confirmLabel="Ya, Masukkan Semua"
          />
        </ActionForm>
      </div>
      <ul className="divide-y divide-amber-200 rounded-xl bg-white">
        {items.map((i) => (
          <li key={`${i.kind}-${i.id}`} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <Link href={`/admin/donatur/${i.userId}`} className="font-bold hover:underline">{i.name}</Link>
              <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                {i.label}
                <Badge tone={i.account === "bsi" ? "info" : "neutral"}>{ACCOUNT_LABEL[i.account] ?? i.account}</Badge>
                {i.paidOn && <span>setor {formatDate(i.paidOn, { short: true })}</span>}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <b className="tabular-nums">{formatRupiah(i.amount)}</b>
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
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
