"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAdminOrNull } from "@/lib/auth";
import {
  dbErrorMessage,
  failure,
  formObject,
  success,
  validationFailure,
  type ActionState,
} from "@/lib/action-state";
import { isRecurring } from "@/lib/recurrence";
import { notifyEventPublished } from "@/lib/notifications";
import { eventSchema, popupSettingsSchema, programSchema, settingsSchema } from "@/lib/validation";

const FORBIDDEN = failure("Anda tidak memiliki akses admin.");
const idSchema = z.uuid();

// ---------------- Agenda ----------------
function omitRecurrence<T extends { recurrence: string; recur_day: number | null; recurrence_end: string | null }>(d: T) {
  const { recurrence: _r, recur_day: _d, recurrence_end: _e, ...rest } = d;
  void _r; void _d; void _e;
  return rest;
}

export async function saveEventAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getAdminOrNull())) return FORBIDDEN;
  // Tombol "Simpan Draf" / "Terbitkan" menentukan status; acara baru tidak pernah terbit tanpa disengaja.
  const intent = formData.get("intent") === "publish" ? "publish" : "draft";
  const parsed = eventSchema.safeParse({ ...formObject(formData), is_published: intent === "publish" ? "true" : "false" });
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();
  const id = formData.get("id");
  const wantsNotify = formData.get("notify_telegram") === "on" && parsed.data.is_published;
  let notifyId: string | null = null;
  if (id) {
    const idOk = idSchema.safeParse(id);
    if (!idOk.success) return failure("ID tidak valid.");
    const { data: old } = await supabase.from("events").select("*").eq("id", idOk.data).maybeSingle();
    // Agenda sekali yang sebelumnya juga sekali tidak menyentuh kolom pengulangan (kompatibel sebelum migrasi dijalankan).
    const payload = parsed.data.recurrence === "none" && !isRecurring(old ?? {}) ? omitRecurrence(parsed.data) : parsed.data;
    const { error } = await supabase.from("events").update(payload).eq("id", idOk.data);
    if (error) return failure(dbErrorMessage(error));
    if (old?.image_path && !old.image_path.startsWith("/") && old.image_path !== parsed.data.image_path) {
      await supabase.storage.from("public-media").remove([old.image_path]);
    }
    // Acara yang sudah terbit tidak diumumkan ulang; hanya draf yang baru diterbitkan.
    if (wantsNotify && old && !old.is_published) notifyId = idOk.data;
  } else {
    const { data: created, error } = await supabase.from("events").insert(parsed.data.recurrence === "none" ? omitRecurrence(parsed.data) : parsed.data).select("id").single();
    if (error) return failure(dbErrorMessage(error));
    if (wantsNotify) notifyId = created.id;
  }
  if (notifyId) {
    const nid = notifyId;
    after(() => notifyEventPublished(nid));
  }
  revalidatePath("/admin/agenda");
  revalidatePath("/", "layout");
  revalidatePath("/acara", "layout");
  revalidatePath("/akun", "layout");
  redirect(`/admin/agenda?${parsed.data.is_published ? (notifyId ? "published=1" : "saved=1") : "draft=1"}`);
}

export async function deleteEventAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getAdminOrNull())) return FORBIDDEN;
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return failure("ID tidak valid.");
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("image_path").eq("id", id.data).maybeSingle();
  const { error } = await supabase.from("events").delete().eq("id", id.data);
  if (error) return failure(dbErrorMessage(error));
  if (ev?.image_path && !ev.image_path.startsWith("/")) await supabase.storage.from("public-media").remove([ev.image_path]);
  revalidatePath("/admin/agenda");
  revalidatePath("/", "layout");
  revalidatePath("/acara", "layout");
  revalidatePath("/akun", "layout");
  redirect("/admin/agenda?deleted=1");
}

// ---------------- Program infaq ----------------
export async function saveProgramAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getAdminOrNull())) return FORBIDDEN;
  const parsed = programSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();
  const id = formData.get("id");
  const payload = { ...parsed.data, sort_order: parsed.data.sort_order ?? 0 };
  const { error } = id
    ? await supabase.from("donation_programs").update(payload).eq("id", String(id))
    : await supabase.from("donation_programs").insert(payload);
  if (error) return failure(dbErrorMessage(error));
  revalidatePath("/admin/program");
  revalidatePath("/", "layout");
  return success(id ? "Program diperbarui." : "Program ditambahkan.");
}

export async function deleteProgramAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getAdminOrNull())) return FORBIDDEN;
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return failure("ID tidak valid.");
  const supabase = await createClient();
  const { error } = await supabase.from("donation_programs").delete().eq("id", id.data);
  if (error) return failure(dbErrorMessage(error));
  revalidatePath("/admin/program");
  revalidatePath("/", "layout");
  return success("Program dihapus.");
}

// ---------------- Pengaturan situs ----------------
export async function saveSettingsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getAdminOrNull())) return FORBIDDEN;
  const parsed = settingsSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("site_settings").update(parsed.data).eq("id", 1);
  if (error) return failure(dbErrorMessage(error));
  revalidatePath("/", "layout");
  return success("Pengaturan berhasil disimpan.");
}

// ---------------- Pengaturan popup info masjid ----------------
export async function savePopupSettingsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getAdminOrNull())) return FORBIDDEN;
  const parsed = popupSettingsSchema.safeParse(formObject(formData));
  if (!parsed.success) return validationFailure(parsed.error);
  const { hero_image_path, ...popup } = parsed.data;
  const supabase = await createClient();
  const { data: old } = await supabase.from("site_settings").select("hero_image_path").eq("id", 1).maybeSingle();
  const { error } = await supabase.from("site_settings").update({ hero_image_path, popup_settings: popup }).eq("id", 1);
  if (error) {
    return failure(/popup_settings/.test(error.message) ? "Jalankan dulu migrasi database terbaru (SQL popup) di Supabase." : dbErrorMessage(error));
  }
  if (old?.hero_image_path && old.hero_image_path !== hero_image_path) {
    await supabase.storage.from("public-media").remove([old.hero_image_path]);
  }
  revalidatePath("/", "layout");
  return success("Pengaturan popup disimpan dan langsung tampil di website.");
}
