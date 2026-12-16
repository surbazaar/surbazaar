import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

const SITE = "https://surbazaar.pk";
export const revalidate = 3600; // rebuilt at most once an hour

/** Every public page, beat, kit and producer profile, so Google can find them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: SITE, lastModified: now, changeFrequency: "daily", priority: 1 },
    ...["/beats", "/kits", "/musicians", "/feed"].map((p) => ({ url: SITE + p, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
    ...["/sell", "/pricing", "/licences", "/verify", "/terms", "/privacy", "/refunds"].map((p) => ({ url: SITE + p, changeFrequency: "monthly" as const, priority: 0.4 })),
  ];
  try {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    const [{ data: beats }, { data: kits }, { data: producers }] = await Promise.all([
      sb.from("beats").select("id, updated_at").eq("status", "approved").order("created_at", { ascending: false }).limit(5000),
      sb.from("sound_kits").select("id, updated_at").eq("status", "approved").limit(2000),
      sb.from("producer_profiles").select("slug").eq("status", "approved").not("slug", "is", null).limit(2000),
    ]);
    for (const b of beats ?? []) pages.push({ url: `${SITE}/beats/${b.id}`, lastModified: b.updated_at ?? undefined, changeFrequency: "weekly", priority: 0.7 });
    for (const k of kits ?? []) pages.push({ url: `${SITE}/kits/${k.id}`, lastModified: k.updated_at ?? undefined, changeFrequency: "weekly", priority: 0.6 });
    for (const p of producers ?? []) pages.push({ url: `${SITE}/p/${p.slug}`, changeFrequency: "weekly", priority: 0.6 });
  } catch {
    // If the database is unreachable, still serve the static pages.
  }
  return pages;
}
