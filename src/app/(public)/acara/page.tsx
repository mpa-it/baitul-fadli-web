import type { Metadata } from "next";
import { EventsList } from "@/components/events/event-views";
import { getPublishedEvents } from "@/lib/queries/events";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "Acara & Kegiatan Masjid",
  description: "Kajian, rapat, dan kegiatan Masjid Baitul Fadli, Gunung Anyar Tambak, Surabaya. Terbuka untuk seluruh jamaah.",
  alternates: { canonical: "/acara" },
};

export default async function PublicEventsPage() {
  const { upcoming, info, past } = await getPublishedEvents();
  return <EventsList upcoming={upcoming} info={info} past={past} basePath="/acara" />;
}
