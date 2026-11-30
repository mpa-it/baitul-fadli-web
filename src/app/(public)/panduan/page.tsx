import type { Metadata } from "next";
import { GuidePage } from "@/components/public/guide-page";
import { GUIDE } from "@/lib/guide-info";

const description = "Unduh Buku Panduan Aplikasi Masjid Baitul Fadli (PDF): cara mendaftar, mengatur donasi rutin, membayar, konfirmasi, dan melihat laporan keuangan. Tanpa login.";

export const metadata: Metadata = {
  title: "Buku Panduan Aplikasi (PDF)",
  description,
  alternates: { canonical: "/panduan" },
  openGraph: { title: "Buku Panduan Aplikasi Masjid Baitul Fadli (PDF)", description, type: "website", images: [{ url: GUIDE.cover, width: 744, height: 1053 }] },
};

export default function PublicGuidePage() {
  return <GuidePage />;
}
