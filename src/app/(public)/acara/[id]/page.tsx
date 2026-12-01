import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventDetail } from "@/components/events/event-views";
import { eventTimeLabel, getPublishedEvent } from "@/lib/queries/events";
import { formatDate } from "@/lib/format";
import { publicMediaUrl } from "@/lib/storage";

export const revalidate = 60;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const e = await getPublishedEvent(id);
  if (!e) return { title: "Acara tidak ditemukan" };
  const poster = publicMediaUrl(e.image_path);
  const when = [e.event_date && formatDate(e.event_date, { weekday: true }), eventTimeLabel(e)].filter(Boolean).join(", ");
  const description = (when ? `${when}. ${e.location}` : e.description.replace(/\s+/g, " ").slice(0, 160) || e.location).trim();
  return {
    title: e.title,
    description,
    alternates: { canonical: `/acara/${e.id}` },
    openGraph: { title: e.title, description, type: "article", images: poster ? [{ url: poster }] : undefined },
  };
}

export default async function PublicEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await getPublishedEvent(id);
  if (!e) notFound();
  return <EventDetail event={e} basePath="/acara" />;
}
