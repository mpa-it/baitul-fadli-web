import { notFound } from "next/navigation";
import { EventDetail } from "@/components/events/event-views";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { toEventItem } from "@/lib/recurrence";
import { jakartaToday } from "@/lib/schedule";

export const metadata = { title: "Pratinjau Acara", robots: { index: false } };

export default async function EventPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
  if (!ev) notFound();
  return (
    <div className="max-w-2xl space-y-4">
      <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900">
        <Badge tone="warning">Pratinjau</Badge>
        <span className="text-sm font-semibold">
          {ev.is_published ? "Acara ini sudah terbit." : "Draf/nonaktif: belum terlihat jamaah."} Tampilan sama seperti yang dilihat jamaah.
        </span>
      </div>
      <EventDetail event={toEventItem(ev, jakartaToday())} basePath={`/admin/agenda/${ev.id}`} backLabel="Kembali ke ubah acara" preview />
    </div>
  );
}
