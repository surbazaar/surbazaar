import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { BEAT_SELECT, KIT_SELECT, KitCard, kitTrack, type BeatRow, type KitRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
import type { Track } from "@/components/player";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Search" };

type Musician = { user_id: string; slug: string; stage_name: string; avatar_path: string | null; followers: number };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim() ?? "";
  const { supabase, user } = await getSession();
  if (!q) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-10 text-center">
        <h1 className="h-display text-4xl">Search</h1>
        <form className="flex gap-2">
          <input name="q" autoFocus placeholder="Tracks, kits, musicians…" className="input h-12 rounded-full px-5" />
          <button className="btn-primary h-12 px-6">Search</button>
        </form>
      </div>
    );
  }
  const [{ data: beats }, { data: kits }, { data: people }, likes] = await Promise.all([
    supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").textSearch("search", q, { type: "websearch", config: "simple" }).order("plays", { ascending: false }).limit(20),
    supabase.from("sound_kits").select(KIT_SELECT).eq("status", "approved").textSearch("search", q, { type: "websearch", config: "simple" }).limit(8),
    supabase.rpc("musicians", { p_q: q, p_limit: 8 }),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { beat_id: string }[] }),
  ]);
  const kitRows = (kits ?? []) as unknown as KitRow[];
  const kitList = kitRows.map(kitTrack).filter(Boolean) as Track[];
  const musicians = (people ?? []) as Musician[];
  const nothing = !beats?.length && !kitRows.length && !musicians.length;

  return (
    <div className="space-y-10">
      <div>
        <h1 className="h-display text-4xl">Results for “{q}”</h1>
        <form className="mt-4 flex max-w-xl gap-2">
          <input name="q" defaultValue={q} className="input" />
          <button className="btn-primary">Search</button>
        </form>
      </div>
      {nothing && <div className="card p-10 text-center text-muted">Nothing found. Try a genre, an instrument or a producer name.</div>}
      {musicians.length > 0 && (
        <section>
          <h2 className="h-display mb-4 text-2xl">Musicians</h2>
          <div className="flex flex-wrap gap-6">
            {musicians.map((m) => (
              <Link key={m.user_id} href={`/p/${m.slug}`} className="group w-24 text-center">
                <Avatar path={m.avatar_path} name={m.stage_name} className="mx-auto h-20 w-20 text-2xl" />
                <div className="mt-2 truncate text-sm font-semibold group-hover:text-saffron">{m.stage_name}</div>
                <div className="text-xs text-muted">{m.followers} followers</div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {beats && beats.length > 0 && (
        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="h-display text-2xl">Tracks</h2>
            <Link href={`/beats?q=${encodeURIComponent(q)}`} className="text-sm text-muted hover:text-saffron">All tracks →</Link>
          </div>
          <TrackList beats={beats as unknown as BeatRow[]} likedIds={(likes.data ?? []).map((l) => l.beat_id)} userId={user?.id ?? null} />
        </section>
      )}
      {kitRows.length > 0 && (
        <section>
          <h2 className="h-display mb-4 text-2xl">Sound kits</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {kitRows.map((k) => <KitCard key={k.id} kit={k} list={kitList} />)}
          </div>
        </section>
      )}
    </div>
  );
}
