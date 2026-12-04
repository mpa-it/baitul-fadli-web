import Link from "next/link";
import { BookOpen } from "lucide-react";
import { ActionForm, SubmitButton, TextField } from "@/components/ui/form";
import { PasswordField } from "@/components/ui/password-field";
import { signUpAction } from "@/lib/actions/auth";

export const metadata = { title: "Daftar Penyumbang" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-xl font-bold">Daftar Akun Penyumbang</h1>
      <p className="mt-1 mb-6 text-slate-600">Cukup nama, nomor HP, dan kata sandi — tanpa email. Akun langsung aktif.</p>
      <ActionForm action={signUpAction} className="space-y-5" resetOnSuccess>
        <TextField label="Nama Lengkap" name="full_name" autoComplete="name" required />
        <TextField
          label="Nomor HP (WhatsApp)"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="08xxxxxxxxxx"
          hint="Nomor ini dipakai untuk masuk ke aplikasi."
          required
        />
        {/* Jebakan bot: tidak terlihat oleh manusia */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
          <label>
            Website
            <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>
        <PasswordField label="Kata Sandi" name="password" autoComplete="new-password" hint="Minimal 8 karakter." required />
        <PasswordField label="Ulangi Kata Sandi" name="password_confirm" autoComplete="new-password" required />
        <p className="text-sm text-slate-600">
          Data pribadi Anda hanya digunakan oleh pengurus masjid untuk keperluan infaq dan tidak ditampilkan ke publik.
        </p>
        <SubmitButton size="lg" className="w-full" pendingText="Mendaftarkan…">
          Daftar
        </SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center">
        <a href="/panduan" className="inline-flex items-center gap-1.5 font-semibold text-brand-800 underline underline-offset-4">
          <BookOpen className="size-4" aria-hidden /> Unduh Buku Panduan (PDF)
        </a>
      </p>
      <p className="mt-3 text-center">
        Sudah punya akun?{" "}
        <Link href="/masuk" className="font-semibold text-brand-800 underline underline-offset-4">
          Masuk
        </Link>
      </p>
    </>
  );
}
