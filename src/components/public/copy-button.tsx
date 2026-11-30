"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Salin teks (mis. nomor rekening) ke clipboard. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          /* clipboard tidak tersedia: pengguna tetap bisa menyalin manual */
        }
      }}
      className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50"
    >
      {done ? <Check className="size-4 text-emerald-700" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {done ? "Tersalin" : label}
    </button>
  );
}
