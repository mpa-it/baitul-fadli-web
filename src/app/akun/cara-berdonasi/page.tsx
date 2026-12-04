import { DonationGuide } from "@/components/public/donation-guide";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Cara Berdonasi" };

export default async function DonorDonationGuidePage() {
  await requireUser("/akun/cara-berdonasi");
  return <DonationGuide offScheduleHref="/akun/setor" />;
}
