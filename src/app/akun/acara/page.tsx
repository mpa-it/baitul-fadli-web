import { EventsList } from "@/components/events/event-views";
import { requireUser } from "@/lib/auth";
import { getPublishedEvents } from "@/lib/queries/events";

export const metadata = { title: "Acara & Kegiatan Masjid", robots: { index: false } };

export default async function DonorEventsPage() {
  await requireUser("/akun/acara");
  const { upcoming, info, past } = await getPublishedEvents();
  return <EventsList upcoming={upcoming} info={info} past={past} basePath="/akun/acara" />;
}
