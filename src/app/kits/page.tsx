import Link from "next/link";
import { KIT_SELECT, KIT_TYPES, KitCard, kitTrack, type KitRow } from "@/components/beat-card";
import type { Track } from "@/components/player";
import { EmptyState, PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Sound kits" };

export default async function KitsPage({ searchParams }: { searchParams: Promise<{ type?: string; q?: string; free?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("sound_kits").select(KIT_SELECT, { count: "exact" }).eq("status", "approved");
  if (sp.type) q = q.eq("kit_type", sp.type);
  if (sp.q?.trim()) q = q.textSearch("search", sp.q.trim(), { type: "websearch", config: "simple" });
  if (sp.free) q = q.eq("price_pkr", 0);
  const { data, count } = await q.order("published_at", { ascending: false }).limit(60);
  const kits = (data ?? []) as unknown as KitRow[];
  const list = kits.map(kitTrack).filter(Boolean) as Track[];
  const chip = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition ${on ? "border-saffron bg-saffron/15 text-saffron" : "border-white/10 text-muted hover:border-saffron/60 hover:text-sand"}`}>{label}</Link>
  );

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Royalty-free" title="Sound kits" accent="& loops"
        sub={`${count ?? 0} drum kits, loops, one-shots and presets — royalty-free for your productions.`}>
        <form className="flex gap-2">
          {sp.type && <input type="hidden" name="type" value={sp.type} />}
          <input name="q" defaultValue={sp.q} placeholder="Search kits" className="input w-56" />
          <button className="btn-primary">Search</button>
        </form>
      </PageHeader>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {chip("/kits", "All", !sp.type && !sp.free)}
        {Object.entries(KIT_TYPES).map(([v, l]) => chip(`/kits?type=${v}`, l, sp.type === v))}
        {chip("/kits?free=1", "Free", !!sp.free)}
      </div>
      {kits.length ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {kits.map((k) => <KitCard key={k.id} kit={k} list={list} />)}
        </div>
      ) : (
        <EmptyState title="Sound kits are coming" href="/studio/kits/new" cta="Upload a kit">
          Dhol one-shots, tabla loops and 808 kits from local producers. Be the first to drop one.
        </EmptyState>
      )}
    </div>
  );
}
