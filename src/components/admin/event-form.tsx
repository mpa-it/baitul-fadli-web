"use client";

import { ActionForm, CheckboxField, SubmitButton, TextField, TextAreaField } from "@/components/ui/form";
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
};

export function EventForm({ initial, imageUrl, today }: { initial?: Ev; imageUrl?: string | null; today: string }) {
  return (
    <ActionForm action={saveEventAction} className="space-y-5">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Judul Kegiatan" name="title" defaultValue={initial?.title} maxLength={150} required />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField label="Tanggal (kosongkan untuk poster informasi)" name="event_date" type="date" defaultValue={initial ? (initial.event_date ?? "") : today} hint="Tanpa tanggal, poster tampil di bagian Informasi & Program." />
        <TextField label="Jam Mulai" name="start_time" type="time" defaultValue={initial?.start_time?.slice(0, 5) ?? ""} />
        <TextField label="Jam Selesai" name="end_time" type="time" defaultValue={initial?.end_time?.slice(0, 5) ?? ""} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Jenis Acara (opsional)" name="category" defaultValue={initial?.category ?? ""} maxLength={60} hint="Contoh: Kajian Spesial, Rapat, Jumat Berkah." />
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
          Status saat ini: {initial?.is_published ? <span className="text-emerald-800">Terbit (terlihat jamaah)</span> : <span className="text-amber-800">Draf (hanya admin yang melihat)</span>}
        </p>
        <CheckboxField
          name="notify_telegram"
          defaultChecked
          label="Kirim notifikasi singkat ke Telegram saat diterbitkan"
          hint="Terkirim sekali ke semua akun yang menautkan Telegram, hanya ketika acara ini berpindah dari draf ke terbit."
        />
        <div className="flex flex-wrap gap-3">
          {initial?.is_published ? (
            <>
              <SubmitButton size="lg" name="intent" value="publish" pendingText="Menyimpan…">Simpan Perubahan</SubmitButton>
              <SubmitButton size="lg" variant="secondary" name="intent" value="draft" pendingText="Menyimpan…">Tarik Jadi Draf</SubmitButton>
            </>
          ) : (
            <>
              <SubmitButton size="lg" variant="secondary" name="intent" value="draft" pendingText="Menyimpan…">Simpan Draf</SubmitButton>
              <SubmitButton size="lg" name="intent" value="publish" pendingText="Menerbitkan…">Terbitkan Sekarang</SubmitButton>
            </>
          )}
        </div>
        {!initial?.is_published && <p className="text-sm text-slate-600">Simpan sebagai draf dulu, periksa lewat Pratinjau, lalu terbitkan.</p>}
      </div>
    </ActionForm>
  );
}
