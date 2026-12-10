import Link from "next/link";
import { notFound } from "next/navigation";
import { ProducerHeader } from "@/components/producer-header";
import { BEAT_SELECT, KIT_SELECT, KitCard, kitTrack, type BeatRow, type KitRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
import type { Track } from "@/components/player";
import { getSession } from "@/lib/auth";
import { publicUrl } from "@/lib/utils";
import { EmptyState } from "@/components/page-header";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: (await params).slug };
}

export default async function ProducerPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { tab = "tracks" } = await searchParams;
  const { supabase, user } = await getSession();
  const { data: p } = await supabase
    .from("producer_profiles")
    .select("user_id, stage_name, city, bio, founding, plan, verified, avatar_path, banner_path, created_at")
    .eq("slug", slug)
    .eq("status", "approved")
    .maybeSingle();
  if (!p) notFound();

  const [{ data: beats }, { data: kits }, { count: followers }, mine, likes] = await Promise.all([
    supabase.from("beats").select(BEAT_SELECT).eq("producer_id", p.user_id).in("status", ["approved", "sold_exclusive"]).order("published_at", { ascending: false }),
    supabase.from("sound_kits").select(KIT_SELECT).eq("producer_id", p.user_id).eq("status", "approved").order("published_at", { ascending: false }),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("producer_id", p.user_id),
    user ? supabase.from("follows").select("producer_id").eq("follower_id", user.id).eq("producer_id", p.user_id).maybeSingle() : Promise.resolve({ data: null }),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { beat_id: string }[] }),
  ]);
  const beatRows = (beats ?? []) as unknown as BeatRow[];
  const kitRows = (kits ?? []) as unknown as KitRow[];
  const kitList = kitRows.map(kitTrack).filter(Boolean) as Track[];
  const plays = beatRows.reduce((s, b) => s + (b.plays ?? 0), 0);
  const banner = publicUrl(p.banner_path);

  return (
    <div className="space-y-8">
      <ProducerHeader
        p={p} banner={banner} followers={followers ?? 0} tracks={beatRows.length} plays={plays}
        userId={user?.id ?? null} following={!!mine.data}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <nav className="inline-flex gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
            {[["tracks", `Tracks (${beatRows.length})`], ["kits", `Sound kits (${kitRows.length})`]].map(([t, l]) => (
              <Link key={t} href={`/p/${slug}?tab=${t}`}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === t ? "bg-saffron text-ink" : "text-muted hover:text-sand"}`}>
                {l}
              </Link>
            ))}
          </nav>
          {tab === "kits" ? (
            kitRows.length ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {kitRows.map((k) => <KitCard key={k.id} kit={k} list={kitList} />)}
              </div>
            ) : <EmptyState title="No sound kits yet" />
          ) : beatRows.length ? (
            <TrackList beats={beatRows} likedIds={(likes.data ?? []).map((l) => l.beat_id)} userId={user?.id ?? null} />
          ) : (
            <EmptyState title="No tracks live yet" />
          )}
        </div>
        <aside className="min-w-0 space-y-4">
          {p.bio && (
            <div className="card p-5">
              <h2 className="label">About</h2>
              <p className="mt-2 whitespace-pre-line text-sm">{p.bio}</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
