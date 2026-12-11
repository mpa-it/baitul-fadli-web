import { ExternalLink } from "lucide-react";
import { Card, PageHeader } from "@/components/ui/card";
import { ActionForm, CheckboxField, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { FileUpload } from "@/components/ui/file-upload";
import { requireAdmin } from "@/lib/auth";
import { getSiteSettings } from "@/lib/queries/public";
import { parsePopupSettings } from "@/lib/popup-settings";
import { savePopupSettingsAction } from "@/lib/actions/admin-content";
import { publicMediaUrl } from "@/lib/storage";

export const metadata = { title: "Popup Info" };

export default async function PopupSettingsPage() {
  await requireAdmin();
  const s = await getSiteSettings();
  const p = parsePopupSettings(s.popup_settings);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Popup Info Masjid"
        description="Atur isi popup yang tampil saat website dibuka dan lewat tombol ⓘ. Perubahan langsung berlaku tanpa mengubah kode."
        action={
          <a href="/" target="_blank" rel="noopener" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50">
            <ExternalLink className="size-4" aria-hidden /> Lihat Website
          </a>
        }
      />
      <ActionForm action={savePopupSettingsAction} className="space-y-6">
        <Card className="space-y-4">
          <h2 className="text-lg font-bold">Tampilan Umum</h2>
          <CheckboxField name="enabled" defaultChecked={p.enabled} label="Aktifkan popup info" hint="Jika dimatikan, popup dan tombol ⓘ di header tidak ditampilkan." />
          <SelectField
            label="Mode Tampilan"
            name="layout"
            defaultValue={p.layout}
            options={[
              { value: "standard", label: "Standar: gambar + judul + deskripsi" },
              { value: "poster", label: "Poster saja: poster besar, teks disembunyikan" },
            ]}
            hint="Mode poster butuh gambar popup. Pengunjung bisa mengetuk poster untuk membukanya ukuran penuh dan memperbesar. Pada mode ini, judul, deskripsi, dan alamat tidak ditampilkan."
          />
          <CheckboxField name="auto_open" defaultChecked={p.auto_open} label="Tampil otomatis saat website dibuka" hint="Sekali per sesi. Pengunjung tetap bisa membukanya lewat tombol ⓘ." />
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-bold">Komponen yang Ditampilkan</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <CheckboxField name="show_photo" defaultChecked={p.show_photo} label="Foto / gambar" />
            <CheckboxField name="show_name" defaultChecked={p.show_name} label="Judul (nama masjid)" />
            <CheckboxField name="show_tagline" defaultChecked={p.show_tagline} label="Slogan / tagline" />
            <CheckboxField name="show_summary" defaultChecked={p.show_summary} label="Deskripsi singkat" />
            <CheckboxField name="show_address" defaultChecked={p.show_address} label="Alamat" />
            <CheckboxField name="show_extra" defaultChecked={p.show_extra} label="Info tambahan / pengumuman" />
            <CheckboxField name="show_cta" defaultChecked={p.show_cta} label="Tombol aksi (mis. Infaq Sekarang)" />
            <CheckboxField name="show_guide" defaultChecked={p.show_guide} label="Tautan Buku Panduan (PDF)" />
          </div>
        </Card>

        <Card className="space-y-5">
          <h2 className="text-lg font-bold">Isi Popup</h2>
          <FileUpload
            name="hero_image_path"
            label="Gambar Popup (opsional)"
            bucket="public-media"
            folder="site"
            defaultPath={s.hero_image_path}
            previewUrl={publicMediaUrl(s.hero_image_path)}
            hint="Jika kosong, memakai gambar bangunan masjid bawaan."
          />
          <TextField label="Judul" name="title" defaultValue={p.title} maxLength={120} hint={`Kosong = memakai nama masjid (${s.mosque_name}).`} />
          <TextAreaField label="Deskripsi" name="description" rows={4} defaultValue={p.description} maxLength={600} hint="Kosong = ringkasan otomatis dari Profil Masjid (Pengaturan)." />
          <TextAreaField label="Info Tambahan / Pengumuman" name="extra_text" rows={3} defaultValue={p.extra_text} maxLength={600} hint="Tampil bila komponen “Info tambahan” diaktifkan. Contoh: jadwal kajian, pengumuman penting." />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Teks Tombol Aksi" name="cta_label" defaultValue={p.cta_label} maxLength={40} placeholder="Infaq Sekarang" />
            <TextField label="Tautan Tombol Aksi" name="cta_url" defaultValue={p.cta_url} maxLength={500} placeholder="/infaq atau https://…" hint="Halaman internal (diawali /) atau alamat https://." />
          </div>
          <TextField label="Teks Tombol Tutup" name="close_label" defaultValue={p.close_label} maxLength={40} />
        </Card>
        <SubmitButton size="lg">Simpan Pengaturan Popup</SubmitButton>
      </ActionForm>
    </div>
  );
}
