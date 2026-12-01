import { notFound } from "next/navigation";
import { EventDetail } from "@/components/events/event-views";
import { requireUser } from "@/lib/auth";
import { getPublishedEvent } from "@/lib/queries/events";

export const metadata = { title: "Acara", robots: { index: false } };

export default async function DonorEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/akun/acara/${id}`);
  const e = await getPublishedEvent(id);
  if (!e) notFound();
  return <EventDetail event={e} basePath="/akun/acara" />;
}
