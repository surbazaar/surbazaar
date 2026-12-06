import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { BEAT_SELECT, KIT_SELECT, KitCard, kitTrack, type BeatRow, type KitRow } from "@/components/beat-card";
import { FollowButton } from "@/components/social";
import { TrackList } from "@/components/track-list";
import type { Track } from "@/components/player";
import { messageUser } from "@/app/actions/social";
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
    .select("user_id, stage_name, city, bio, founding, plan, verified, avatar_path, banner_path, instagram, youtube, soundcloud, created_at")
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
  const socials = [
    ["Instagram", p.instagram && (p.instagram.startsWith("http") ? p.instagram : `https://instagram.com/${p.instagram.replace("@", "")}`)],
    ["YouTube", p.youtube],
    ["SoundCloud", p.soundcloud],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <div className="space-y-8">
      <div className="relative -mx-4 -mt-8">
        <div className="relative h-56 overflow-hidden sm:h-72">
          {banner ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              <div className="glow absolute inset-0" />
              <div className="ajrak absolute inset-0" />
              <div className="absolute inset-x-0 bottom-10 flex h-24 items-end justify-center gap-1.5 opacity-40">
                {Array.from({ length: 48 }, (_, i) => (
                  <span key={i} className="w-1.5 origin-bottom animate-wave rounded-full bg-saffron" style={{ height: `${20 + ((i * 37) % 80)}%`, animationDelay: `${(i % 12) * 0.1}s` }} />
                ))}
              </div>
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink" />
        </div>
        <div className="relative mx-auto flex max-w-7xl flex-wrap items-end gap-6 px-4">
          <Avatar path={p.avatar_path} name={p.stage_name} className="-mt-20 h-36 w-36 text-5xl shadow-[0_20px_60px_-10px_rgb(0_0_0/0.9)] ring-4 ring-ink" />
          <div className="min-w-0 flex-1 animate-rise">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="h-display truncate text-4xl sm:text-5xl">{p.stage_name}</h1>
              {p.verified && <span className="badge border-teal/60 text-teal">✓ Verified</span>}
              {p.plan === "pro" && <span className="badge border-saffron/50 text-saffron">PRO</span>}
              {p.founding && <span className="badge border-teal/50 text-teal">Founding producer</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-6 text-sm">
              <span className="text-muted">{p.city ?? "Pakistan"}</span>
              {[[followers ?? 0, "followers"], [beatRows.length, "tracks"], [plays, "plays"]].map(([n, l]) => (
                <span key={l as string}><b className="h-display text-sand">{Number(n).toLocaleString()}</b> <span className="text-muted">{l}</span></span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <FollowButton producerId={p.user_id} userId={user?.id ?? null} following={!!mine.data} />
            {user && user.id !== p.user_id && (
              <form action={messageUser}>
                <input type="hidden" name="user_id" value={p.user_id} />
                <button className="btn-ghost">Message</button>
              </form>
            )}
            {!user && <Link href={`/login?next=/p/${slug}`} className="btn-ghost">Message</Link>}
            {user?.id === p.user_id && <Link href="/studio/profile" className="btn-ghost">Edit profile</Link>}
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
        <div className="space-y-5">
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
        <aside className="space-y-4">
          {p.bio && (
            <div className="card p-5">
              <h2 className="label">About</h2>
              <p className="mt-2 whitespace-pre-line text-sm">{p.bio}</p>
            </div>
          )}
          {socials.length > 0 && (
            <div className="card space-y-2 p-5">
              <h2 className="label">Links</h2>
              {socials.map(([label, url]) => (
                <a key={label} href={url} target="_blank" rel="noreferrer noopener" className="link block text-sm">{label} ↗</a>
              ))}
            </div>
          )}
          <div className="card relative overflow-hidden border-saffron/30 p-5 text-sm text-muted">
            <div className="glow pointer-events-none absolute inset-0 opacity-60" />
            <span className="relative">Want a custom beat or an exclusive? Send {p.stage_name} a message.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
