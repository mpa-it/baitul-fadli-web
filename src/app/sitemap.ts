import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { GUIDE } from "@/lib/guide-info";

export default function sitemap(): MetadataRoute.Sitemap {
  const u = (p: string) => `${publicEnv.siteUrl}${p}`;
  return [
    { url: u("/"), changeFrequency: "weekly", priority: 1 },
    { url: u("/panduan"), changeFrequency: "monthly", priority: 0.9 },
    { url: u(GUIDE.pdf), changeFrequency: "monthly", priority: 0.8 },
    { url: u("/cara-berdonasi"), changeFrequency: "monthly", priority: 0.8 },
    { url: u("/keuangan"), changeFrequency: "weekly", priority: 0.7 },
    { url: u("/daftar"), changeFrequency: "yearly", priority: 0.5 },
    { url: u("/masuk"), changeFrequency: "yearly", priority: 0.3 },
  ];
}
