import Link from "next/link";
import { BEAT_SELECT, KIT_SELECT, KitCard, kitTrack, type BeatRow, type KitRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
import { Avatar } from "@/components/avatar";
import { FollowButton } from "@/components/social";
import type { Track } from "@/components/player";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Feed" };

type Musician = { user_id: string; slug: string; stage_name: string; avatar_path: string | null; followers: number; city: string | null };

export default async function FeedPage() {
  const { supabase, user } = await requireUser("/feed");
  const { data: follows } = await supabase.from("follows").select("producer_id").eq("follower_id", user.id);
  const ids = (follows ?? []).map((f) => f.producer_id);

  const [{ data: beats }, { data: kits }, { data: likes }, { data: suggest }] = await Promise.all([
    ids.length ? supabase.from("beats").select(BEAT_SELECT).in("producer_id", ids).eq("status", "approved").order("published_at", { ascending: false }).limit(40) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("sound_kits").select(KIT_SELECT).in("producer_id", ids).eq("status", "approved").order("published_at", { ascending: false }).limit(12) : Promise.resolve({ data: [] }),
    supabase.from("likes").select("beat_id").eq("user_id", user.id),
    supabase.rpc("musicians", { p_limit: 12 }),
  ]);
  const kitRows = (kits ?? []) as unknown as KitRow[];
  const kitList = kitRows.map(kitTrack).filter(Boolean) as Track[];
  const suggestions = ((suggest ?? []) as Musician[]).filter((m) => !ids.includes(m.user_id) && m.user_id !== user.id).slice(0, 6);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
      <div className="space-y-8">
        <div>
          <h1 className="h-display text-4xl">Your feed</h1>
          <p className="mt-1 text-sm text-muted">New drops from the {ids.length} {ids.length === 1 ? "musician" : "musicians"} you follow.</p>
        </div>
        {!ids.length ? (
          <div className="card p-10 text-center text-muted">
            Follow producers to see their new beats and kits here.
            <div className="mt-4"><Link href="/musicians" className="btn-primary">Find musicians</Link></div>
          </div>
        ) : (
          <>
            {(beats ?? []).length ? (
              <TrackList beats={beats as unknown as BeatRow[]} likedIds={(likes ?? []).map((l) => l.beat_id)} userId={user.id} />
            ) : (
              <div className="card p-8 text-center text-muted">No new tracks from people you follow yet.</div>
            )}
            {kitRows.length > 0 && (
              <section>
                <h2 className="h-display mb-4 text-2xl">New sound kits</h2>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {kitRows.map((k) => <KitCard key={k.id} kit={k} list={kitList} />)}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <aside className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Who to follow</h2>
        {suggestions.length ? suggestions.map((m) => (
          <div key={m.user_id} className="card flex items-center gap-3 p-3">
            <Avatar path={m.avatar_path} name={m.stage_name} className="h-10 w-10" />
            <Link href={`/p/${m.slug}`} className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold hover:text-saffron">{m.stage_name}</div>
              <div className="text-xs text-muted">{m.followers} followers</div>
            </Link>
            <FollowButton producerId={m.user_id} userId={user.id} following={false} small />
          </div>
        )) : <p className="text-sm text-muted">You follow everyone already!</p>}
      </aside>
    </div>
  );
}
