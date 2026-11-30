import type { Metadata } from "next";
import { GuidePage } from "@/components/public/guide-page";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Buku Panduan Aplikasi (PDF)", robots: { index: false } };

export default async function DonorGuidePage() {
  await requireUser("/akun/panduan");
  return <GuidePage />;
}
