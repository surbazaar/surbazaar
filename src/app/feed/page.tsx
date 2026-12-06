import Link from "next/link";
import { BEAT_SELECT, KIT_SELECT, KitCard, kitTrack, type BeatRow, type KitRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
import { Avatar } from "@/components/avatar";
import { FollowButton } from "@/components/social";
import type { Track } from "@/components/player";
import { EmptyState, PageHeader, SectionTitle } from "@/components/page-header";
import { requireUser } from "@/lib/auth";
import { genreLabel } from "@/lib/constants";

export const metadata = { title: "Feed" };

type Musician = { user_id: string; slug: string; stage_name: string; avatar_path: string | null; followers: number; city: string | null };

// Values go inside a PostgREST filter, so keep them to safe characters.
const clean = (v: string) => v.replace(/[^\p{L}\p{N} &'-]/gu, "").trim();

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ tab?: string; welcome?: string }> }) {
  const { tab: rawTab, welcome } = await searchParams;
  const { supabase, user } = await requireUser("/feed");
  const [{ data: me }, { data: follows }, { data: likes }, { data: suggest }] = await Promise.all([
    supabase.from("profiles").select("fav_genres, fav_tags").eq("id", user.id).single(),
    supabase.from("follows").select("producer_id").eq("follower_id", user.id),
    supabase.from("likes").select("beat_id").eq("user_id", user.id),
    supabase.rpc("musicians", { p_limit: 12 }),
  ]);
  const ids = (follows ?? []).map((f) => f.producer_id);
  const favGenres = ((me?.fav_genres ?? []) as string[]).map(clean).filter(Boolean);
  const favTags = ((me?.fav_tags ?? []) as string[]).map(clean).filter(Boolean);
  const hasPrefs = favGenres.length + favTags.length + ids.length > 0;
  const tab = rawTab === "following" ? "following" : "for-you";
  const likedIds = (likes ?? []).map((l) => l.beat_id);

  let beats: BeatRow[] = [];
  let kitRows: KitRow[] = [];
  let filler = false;
  if (tab === "for-you") {
    const ors = [
      favGenres.length ? `genre.in.(${favGenres.map((g) => `"${g}"`).join(",")})` : null,
      favTags.length ? `tags.ov.{${favTags.map((t) => `"${t}"`).join(",")}}` : null,
      ids.length ? `producer_id.in.(${ids.join(",")})` : null,
    ].filter(Boolean).join(",");
    const matched = ors
      ? ((await supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").or(ors).order("plays", { ascending: false }).limit(40)).data ?? [])
      : [];
    beats = matched as unknown as BeatRow[];
    if (beats.length < 10) {
      // Not enough matches yet: top up with what's trending so the feed is never empty.
      const { data: trending } = await supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").order("plays", { ascending: false }).limit(30);
      const seen = new Set(beats.map((b) => b.id));
      const extra = ((trending ?? []) as unknown as BeatRow[]).filter((b) => !seen.has(b.id));
      filler = extra.length > 0;
      beats = [...beats, ...extra];
    }
  } else if (ids.length) {
    const [{ data: b }, { data: k }] = await Promise.all([
      supabase.from("beats").select(BEAT_SELECT).in("producer_id", ids).eq("status", "approved").order("published_at", { ascending: false }).limit(40),
      supabase.from("sound_kits").select(KIT_SELECT).in("producer_id", ids).eq("status", "approved").order("published_at", { ascending: false }).limit(12),
    ]);
    beats = (b ?? []) as unknown as BeatRow[];
    kitRows = (k ?? []) as unknown as KitRow[];
  }
  const kitList = kitRows.map(kitTrack).filter(Boolean) as Track[];
  const suggestions = ((suggest ?? []) as Musician[]).filter((m) => !ids.includes(m.user_id) && m.user_id !== user.id).slice(0, 6);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-6">
        <PageHeader eyebrow={tab === "for-you" ? "Made for you" : "Following"} title="Your" accent="feed"
          sub={tab === "for-you" ? "Beats picked from the genres, tags and creators you chose." : `New drops from the ${ids.length} ${ids.length === 1 ? "musician" : "musicians"} you follow.`} />

        {welcome && (
          <div className="card relative flex flex-wrap items-center gap-4 overflow-hidden border-saffron/40 p-5">
            <div className="glow pointer-events-none absolute inset-0 opacity-70" />
            <div className="relative flex-1">
              <p className="h-display text-lg">Your feed is ready 🎧</p>
              <p className="text-sm text-muted">Hit play on anything below. Like tracks to save them, and follow producers to see their next drops.</p>
            </div>
            <Link href="/feed" className="btn-ghost relative">Got it</Link>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <nav className="inline-flex gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
            {[["for-you", "For you"], ["following", `Following (${ids.length})`]].map(([t, l]) => (
              <Link key={t} href={t === "for-you" ? "/feed" : "/feed?tab=following"}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === t ? "bg-saffron text-ink" : "text-muted hover:text-sand"}`}>{l}</Link>
            ))}
          </nav>
          <Link href="/onboarding?edit=1" className="text-sm text-muted hover:text-saffron">Edit my taste</Link>
        </div>

        {tab === "for-you" && (favGenres.length > 0 || favTags.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted">Because you like</span>
            {favGenres.map((g) => <Link key={g} href={`/beats?genre=${g}`} className="badge border-saffron/40 text-saffron hover:bg-saffron/10">{genreLabel(g)}</Link>)}
            {favTags.slice(0, 10).map((t) => <Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="badge hover:border-saffron/50 hover:text-saffron">#{t}</Link>)}
          </div>
        )}

        {tab === "for-you" ? (
          beats.length ? (
            <>
              {!hasPrefs && (
                <p className="text-sm text-muted">Tell us what you like and this feed gets smarter. <Link href="/onboarding?edit=1" className="link">Pick genres & tags</Link></p>
              )}
              <TrackList beats={beats} likedIds={likedIds} userId={user.id} />
              {filler && hasPrefs && <p className="text-xs text-muted">We added trending tracks while more beats in your genres arrive.</p>}
            </>
          ) : (
            <EmptyState title="Nothing here yet" href="/beats" cta="Browse all tracks">New beats are landing every day — check back soon.</EmptyState>
          )
        ) : !ids.length ? (
          <EmptyState title="You're not following anyone yet" href="/musicians" cta="Find musicians">Follow producers to see their new beats and kits here.</EmptyState>
        ) : (
          <>
            {beats.length ? (
              <TrackList beats={beats} likedIds={likedIds} userId={user.id} />
            ) : (
              <EmptyState title="No new tracks yet">The people you follow haven&apos;t dropped anything new.</EmptyState>
            )}
            {kitRows.length > 0 && (
              <section>
                <SectionTitle>New sound kits</SectionTitle>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {kitRows.map((k) => <KitCard key={k.id} kit={k} list={kitList} />)}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <aside className="space-y-3 lg:pt-16">
        <h2 className="label">Who to follow</h2>
        {suggestions.length ? suggestions.map((m) => (
          <div key={m.user_id} className="card card-hover flex items-center gap-3 rounded-2xl p-3">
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
