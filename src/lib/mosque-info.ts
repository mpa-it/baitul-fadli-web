import { parseRichText } from "@/components/public/rich-text";
import type { MosqueInfo } from "@/components/app/mosque-info-dialog";
import type { SiteSettings } from "@/lib/queries/public";
import { publicMediaUrl } from "@/lib/storage";
import { parsePopupSettings, safePopupUrl } from "@/lib/popup-settings";

/** Ringkasan singkat untuk popup: paragraf pertama artikel profil (tanpa salam), maks ±220 karakter. */
export function mosqueInfoFrom(s: SiteSettings): MosqueInfo {
  const first = parseRichText(s.profile_content ?? "").find(
    (b) => b.type === "p" && !(/^assalamu/i.test(b.text) && b.text.length < 80),
  );
  let summary = first && "text" in first ? first.text.replace(/\*+/g, "") : "";
  if (summary.length > 220) summary = `${summary.slice(0, 217).replace(/\s+\S*$/, "")}…`;
  const cfg = parsePopupSettings(s.popup_settings);
  const ctaUrl = safePopupUrl(cfg.cta_url);
  return {
    name: cfg.title.trim() || s.mosque_name,
    tagline: s.tagline,
    summary: cfg.description.trim() || summary,
    address: s.address,
    photo: publicMediaUrl(s.hero_image_path),
    extra: cfg.extra_text.trim(),
    ctaLabel: cfg.cta_label.trim(),
    ctaUrl: ctaUrl ?? "",
    closeLabel: cfg.close_label.trim() || "Lanjutkan",
    enabled: cfg.enabled,
    layout: cfg.layout,
    autoOpen: cfg.auto_open,
    show: {
      photo: cfg.show_photo,
      name: cfg.show_name,
      tagline: cfg.show_tagline,
      summary: cfg.show_summary,
      address: cfg.show_address,
      extra: cfg.show_extra,
      cta: cfg.show_cta,
      guide: cfg.show_guide,
    },
  };
}
