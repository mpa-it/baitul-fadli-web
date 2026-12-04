import { DonationGuide } from "@/components/public/donation-guide";

export const metadata = { title: "Cara Berinfaq" };

export default function PublicDonationGuidePage() {
  return <DonationGuide offScheduleHref="/masuk?next=/akun/konfirmasi" />;
}
