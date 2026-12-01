import Link from "next/link";
import { KIT_SELECT, KIT_TYPES, KitCard, kitTrack, type KitRow } from "@/components/beat-card";
import type { Track } from "@/components/player";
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
    <Link key={href} href={href} className={on ? "btn-primary px-3 py-1 text-xs" : "btn-ghost px-3 py-1 text-xs"}>{label}</Link>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl">Sound kits</h1>
          <p className="mt-1 text-sm text-muted">{count ?? 0} drum kits, loops, one-shots and presets — royalty-free for your productions.</p>
        </div>
        <form className="flex gap-2">
          {sp.type && <input type="hidden" name="type" value={sp.type} />}
          <input name="q" defaultValue={sp.q} placeholder="Search kits" className="input w-56" />
          <button className="btn-primary">Search</button>
        </form>
      </div>
      <div className="flex flex-wrap gap-2">
        {chip("/kits", "All", !sp.type && !sp.free)}
        {Object.entries(KIT_TYPES).map(([v, l]) => chip(`/kits?type=${v}`, l, sp.type === v))}
        {chip("/kits?free=1", "Free", !!sp.free)}
      </div>
      {kits.length ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {kits.map((k) => <KitCard key={k.id} kit={k} list={list} />)}
        </div>
      ) : (
        <div className="card p-10 text-center text-muted">
          No kits here yet. <Link href="/studio/kits/new" className="link">Producers: upload a kit</Link>
        </div>
      )}
    </div>
  );
}
