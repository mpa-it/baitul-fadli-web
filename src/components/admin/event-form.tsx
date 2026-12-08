"use client";

import { useState } from "react";
import { ActionForm, CheckboxField, SelectField, SubmitButton, TextField, TextAreaField } from "@/components/ui/form";
import { ISO_DAY_NAMES } from "@/lib/recurrence";
import { FileUpload } from "@/components/ui/file-upload";
import { saveEventAction } from "@/lib/actions/admin-content";

type Ev = {
  id: string;
  title: string;
  description: string;
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string;
  category: string;
  time_text: string;
  image_path: string | null;
  is_published: boolean;
  recurrence?: string;
  recur_day?: number | null;
  recurrence_end?: string | null;
};

export function EventForm({ initial, imageUrl, today }: { initial?: Ev; imageUrl?: string | null; today: string }) {
  const [kind, setKind] = useState<"sekali" | "rutin">(initial?.recurrence && initial.recurrence !== "none" ? "rutin" : "sekali");
  const [pattern, setPattern] = useState(initial?.recurrence && initial.recurrence !== "none" ? initial.recurrence : "weekly");
  const rutin = kind === "rutin";
  const on = initial?.is_published;
  return (
    <ActionForm action={saveEventAction} className="space-y-5">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField label={rutin ? "Nama Kegiatan" : "Judul Kegiatan"} name="title" defaultValue={initial?.title} maxLength={150} required />

      <fieldset className="space-y-2">
        <legend className="font-semibold text-slate-900">Jenis Agenda</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["sekali", "Agenda Sekali", "Satu kali pada tanggal tertentu, atau poster informasi tanpa tanggal."], ["rutin", "Agenda Rutin", "Berulang otomatis: setiap hari, minggu, atau bulan."]] as const).map(([v, t, h]) => (
            <label key={v} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 ${kind === v ? "border-brand-700 bg-brand-50" : "border-slate-300 bg-white"}`}>
              <input type="radio" name="kind" value={v} checked={kind === v} onChange={() => setKind(v)} className="mt-1 size-5 accent-brand-700" />
              <span><b className="block">{t}</b><span className="text-sm text-slate-600">{h}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <input type="hidden" name="recurrence" value={rutin ? pattern : "none"} />

      {rutin && (
        <div className="space-y-5 rounded-2xl border border-brand-200 bg-brand-50/50 p-4">
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              label="Pola Pengulangan"
              name="pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              options={[{ value: "daily", label: "Setiap hari" }, { value: "weekly", label: "Setiap minggu" }, { value: "monthly", label: "Setiap bulan" }]}
            />
            {pattern === "weekly" && (
              <SelectField
                label="Hari Pelaksanaan"
                name="recur_day"
                defaultValue={String(initial?.recur_day ?? 2)}
                options={ISO_DAY_NAMES.map((n, i) => ({ value: String(i + 1), label: n }))}
              />
            )}
            {pattern === "monthly" && (
              <TextField label="Tanggal Tiap Bulan" name="recur_day" type="number" min={1} max={31} defaultValue={initial?.recur_day ?? 1} hint="Bulan yang lebih pendek memakai tanggal terakhir bulan itu." required />
            )}
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Tanggal Mulai" name="event_date" type="date" defaultValue={initial?.event_date ?? today} required />
            <TextField label="Tanggal Berakhir (opsional)" name="recurrence_end" type="date" defaultValue={initial?.recurrence_end ?? ""} hint="Kosongkan bila tanpa batas waktu." />
          </div>
          <p className="text-sm text-slate-700">Perubahan jadwal berlaku untuk pelaksanaan berikutnya. Agenda tampil otomatis, tidak perlu dibuat ulang tiap periode.</p>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-3">
        {!rutin && <TextField label="Tanggal (kosongkan untuk poster informasi)" name="event_date" type="date" defaultValue={initial ? (initial.event_date ?? "") : today} hint="Tanpa tanggal, poster tampil di bagian Informasi & Program." />}
        <TextField label="Jam Mulai" name="start_time" type="time" defaultValue={initial?.start_time?.slice(0, 5) ?? ""} />
        <TextField label="Jam Selesai" name="end_time" type="time" defaultValue={initial?.end_time?.slice(0, 5) ?? ""} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Jenis Kegiatan (opsional)" name="category" defaultValue={initial?.category ?? ""} maxLength={60} hint="Contoh: Kajian Spesial, Rapat, Jumat Berkah." />
        <TextField label="Keterangan Waktu (opsional)" name="time_text" defaultValue={initial?.time_text ?? ""} maxLength={120} hint="Bila diisi, tampil menggantikan jam. Contoh: Ba'da Isya, 19.00 WIB - selesai." />
      </div>
      <TextField label="Lokasi" name="location" defaultValue={initial?.location ?? "Masjid Baitul Fadli"} maxLength={200} />
      <TextAreaField label="Deskripsi" name="description" rows={6} defaultValue={initial?.description} maxLength={5000} />
      <FileUpload
        name="image_path"
        label="Poster Acara (opsional)"
        bucket="public-media"
        folder="events"
        defaultPath={initial?.image_path}
        previewUrl={imageUrl}
        hint="Unggah poster/undangan. Gambar diperkecil otomatis agar ringan dibuka."
      />
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm font-semibold text-slate-800">
          Status saat ini: {on ? <span className="text-emerald-800">{rutin ? "Aktif (tampil di jadwal jamaah)" : "Terbit (terlihat jamaah)"}</span> : <span className="text-amber-800">{rutin ? "Nonaktif / draf (tidak tampil bagi jamaah)" : "Draf (hanya admin yang melihat)"}</span>}
        </p>
        <CheckboxField
          name="notify_telegram"
          defaultChecked
          label={rutin ? "Kirim notifikasi singkat ke Telegram saat diaktifkan" : "Kirim notifikasi singkat ke Telegram saat diterbitkan"}
          hint="Terkirim sekali ke semua akun yang menautkan Telegram, hanya ketika acara ini berpindah dari draf ke terbit."
        />
        <div className="flex flex-wrap gap-3">
          {on ? (
            <>
              <SubmitButton size="lg" name="intent" value="publish" pendingText="Menyimpan…">Simpan Perubahan</SubmitButton>
              <SubmitButton size="lg" variant="secondary" name="intent" value="draft" pendingText="Menyimpan…">{rutin ? "Nonaktifkan" : "Tarik Jadi Draf"}</SubmitButton>
            </>
          ) : (
            <>
              <SubmitButton size="lg" variant="secondary" name="intent" value="draft" pendingText="Menyimpan…">{rutin ? "Simpan (Nonaktif)" : "Simpan Draf"}</SubmitButton>
              <SubmitButton size="lg" name="intent" value="publish" pendingText="Menyimpan…">{rutin ? (initial ? "Aktifkan Kembali" : "Simpan & Aktifkan") : "Terbitkan Sekarang"}</SubmitButton>
            </>
          )}
        </div>
        {!initial?.is_published && <p className="text-sm text-slate-600">{rutin ? "Agenda nonaktif tidak tampil bagi jamaah. Aktifkan kapan saja; jadwal berikutnya dihitung otomatis." : "Simpan sebagai draf dulu, periksa lewat Pratinjau, lalu terbitkan."}</p>}
      </div>
    </ActionForm>
  );
}
