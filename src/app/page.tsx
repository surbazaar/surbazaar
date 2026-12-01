import Link from "next/link";
import { BEAT_SELECT, BeatCard, KIT_SELECT, KitCard, beatTrack, kitTrack, type BeatRow, type KitRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
import type { Track } from "@/components/player";
import { getSession } from "@/lib/auth";
import { GENRES } from "@/lib/constants";
import { Avatar } from "@/components/avatar";

export default async function Home() {
  const { supabase, user } = await getSession();
  const now = new Date().toISOString();
  const [{ data: featured }, { data: trending }, { data: latest }, { data: kits }, { data: musicians }, likes] = await Promise.all([
    supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").gt("featured_until", now).order("featured_until", { ascending: false }).limit(6),
    supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").order("plays", { ascending: false }).limit(10),
    supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").order("published_at", { ascending: false }).limit(12),
    supabase.from("sound_kits").select(KIT_SELECT).eq("status", "approved").order("published_at", { ascending: false }).limit(6),
    supabase.rpc("musicians", { p_limit: 8 }),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { beat_id: string }[] }),
  ]);
  const feat = (featured ?? []) as unknown as BeatRow[];
  const trend = (trending ?? []) as unknown as BeatRow[];
  const fresh = (latest ?? []) as unknown as BeatRow[];
  const kitRows = (kits ?? []) as unknown as KitRow[];
  const likedIds = (likes.data ?? []).map((l) => l.beat_id);
  const freshList = fresh.map(beatTrack).filter(Boolean) as Track[];
  const featList = feat.map(beatTrack).filter(Boolean) as Track[];
  const kitList = kitRows.map(kitTrack).filter(Boolean) as Track[];

  return (
    <div className="space-y-14">
      {/* Hero */}
      <section className="ajrak relative overflow-hidden rounded-3xl border border-line px-6 py-12 sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-saffron/10 blur-3xl" />
        <p className="text-xs font-semibold tracking-[0.25em] text-saffron uppercase">Pakistan&apos;s beat marketplace</p>
        <h1 className="h-display mt-3 max-w-3xl text-4xl leading-tight sm:text-6xl">Find your next hit.</h1>
        <p className="mt-4 max-w-xl text-lg text-muted">
          Beats, sound kits and producers from across Pakistan. Licensed properly, paid in PKR.
        </p>
        <form action="/search" className="mt-7 flex max-w-xl gap-2">
          <input name="q" placeholder="Try “dhol drill”, “sufi”, “90 bpm”…" className="input h-12 rounded-full px-5 text-base" />
          <button className="btn-primary h-12 px-6">Search</button>
        </form>
        <div className="mt-5 flex flex-wrap gap-2">
          {GENRES.slice(0, 8).map((g) => (
            <Link key={g.value} href={`/beats?genre=${g.value}`} className="rounded-full border border-line bg-ink/40 px-3 py-1 text-xs text-muted hover:border-saffron hover:text-saffron">
              {g.label}
            </Link>
          ))}
        </div>
      </section>

      {feat.length > 0 && (
        <Section title="Featured" href="/beats?featured=1">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {feat.map((b) => <BeatCard key={b.id} beat={b} list={featList} />)}
          </div>
        </Section>
      )}

      <Section title="Trending tracks" href="/beats?sort=popular">
        {trend.length ? (
          <TrackList beats={trend} likedIds={likedIds} userId={user?.id ?? null} />
        ) : (
          <Empty>
            The first tracks are being reviewed. <Link href="/sell" className="link">Producers: start selling</Link> and become a founding producer.
          </Empty>
        )}
      </Section>

      {fresh.length > 0 && (
        <Section title="New & notable" href="/beats">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {fresh.map((b) => <BeatCard key={b.id} beat={b} list={freshList} />)}
          </div>
        </Section>
      )}

      <Section title="Sound kits" href="/kits">
        {kitRows.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {kitRows.map((k) => <KitCard key={k.id} kit={k} list={kitList} />)}
          </div>
        ) : (
          <Empty>Drum kits, loops and presets from local producers are coming soon.</Empty>
        )}
      </Section>

      {musicians && musicians.length > 0 && (
        <Section title="Top musicians" href="/musicians">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
            {musicians.map((m: { user_id: string; slug: string; stage_name: string; avatar_path: string | null; followers: number }) => (
              <Link key={m.user_id} href={`/p/${m.slug}`} className="group text-center">
                <Avatar path={m.avatar_path} name={m.stage_name} className="mx-auto h-24 w-24 text-3xl transition group-hover:ring-2 group-hover:ring-saffron" />
                <div className="mt-2 truncate text-sm font-semibold group-hover:text-saffron">{m.stage_name}</div>
                <div className="text-xs text-muted">{m.followers} followers</div>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <section>
        <h2 className="h-display text-2xl">Browse by genre</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {GENRES.map((g, i) => (
            <Link key={g.value} href={`/beats?genre=${g.value}`}
              className="ajrak flex h-20 items-end rounded-xl border border-line p-3 font-semibold transition hover:border-saffron hover:text-saffron"
              style={{ backgroundColor: `hsl(${(i * 23) % 50 + 10} 40% 13%)` }}>
              {g.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-6 rounded-3xl border border-line bg-panel p-8 md:grid-cols-[1.3fr_1fr] md:items-center">
        <div>
          <h2 className="h-display text-3xl">Make beats? Sell them here.</h2>
          <p className="mt-2 text-muted">
            Your own store page, licence PDFs on every sale, discount codes, analytics and payouts to JazzCash,
            Easypaisa or your bank. Keep 80% on the free plan, 90% on Pro.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/sell" className="btn-primary">Start selling</Link>
            <Link href="/pricing" className="btn-ghost">See seller plans</Link>
          </div>
        </div>
        <ul className="grid gap-2 text-sm text-muted">
          {["Upload beats and sound kits", "Message buyers and collaborators", "Track plays, likes and sales", "Get paid weekly in PKR"].map((x) => (
            <li key={x} className="flex items-center gap-2"><span className="text-saffron">✓</span>{x}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Section({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between">
        <h2 className="h-display text-2xl">{title}</h2>
        {href && <Link href={href} className="text-sm text-muted hover:text-saffron">See all →</Link>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-8 text-center text-muted">{children}</div>;
}
