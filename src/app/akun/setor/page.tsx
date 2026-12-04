import { redirect } from "next/navigation";

/** Dipindahkan ke halaman Konfirmasi Transfer (tautan lama tetap berfungsi). */
export default function OffSchedulePage() {
  redirect("/akun/konfirmasi?jenis=muka");
}
