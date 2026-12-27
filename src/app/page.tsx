import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Artwork, BEAT_SELECT, BeatCard, KIT_SELECT, KitCard, beatTrack, fromPrice, kitTrack, type BeatRow, type KitRow } from "@/components/beat-card";
import { LogoMark } from "@/components/logo";
import { TrackPlayButton, type Track } from "@/components/player";
import { TrackList } from "@/components/track-list";
import { getSession } from "@/lib/auth";
import { GENRES, SHOW_KITS } from "@/lib/constants";
import { pkr } from "@/lib/utils";

type Musician = { user_id: string; slug: string; stage_name: string; city: string | null; avatar_path: string | null; followers: number; beats: number; verified: boolean };

const GENRE_TILES: Record<string, string> = {
  "desi-hiphop": "from-orange-500/40", trap: "from-red-500/40", drill: "from-zinc-400/30", "boom-bap": "from-amber-600/40",
  punjabi: "from-yellow-500/40", "sufi-fusion": "from-emerald-500/30", "qawwali-inspired": "from-teal-500/30", sindhi: "from-sky-500/30",
  pashto: "from-indigo-500/30", rnb: "from-fuchsia-500/30", lofi: "from-violet-500/30", pop: "from-pink-500/30",
  afrobeat: "from-lime-500/30", cinematic: "from-blue-500/30", other: "from-neutral-500/30",
};

/** Tells Google the site's name and logo. */
const SITE_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "SurBazaar", alternateName: ["Sur Bazaar", "surbazaar.pk"], url: "https://surbazaar.pk/" },
    { "@type": "Organization", name: "SurBazaar", url: "https://surbazaar.pk/", logo: "https://surbazaar.pk/icon-512.png", sameAs: ["https://instagram.com/surbazaar27"] },
  ],
};

export default async function Home() {
  const { supabase, user } = await getSession();
  const now = new Date().toISOString();
  const [{ data: featured }, { data: trending }, { data: latest }, { data: kits }, { data: musicians }, likes, beatCount, producerCount, kitCount] = await Promise.all([
    supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").gt("featured_until", now).order("featured_until", { ascending: false }).limit(6),
    supabase.rpc("trending_beats", { p_limit: 8 }).then(async ({ data: hot }) => {
      const ids = ((hot ?? []) as { beat_id: string }[]).map((h) => h.beat_id);
      // If the ranking can't load, fall back to the most played beats.
      if (!ids.length) return supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").order("plays", { ascending: false }).limit(8);
      const { data } = await supabase.from("beats").select(BEAT_SELECT).in("id", ids);
      const rows = (data ?? []) as unknown as BeatRow[];
      return { data: rows.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id)) };
    }),
    supabase.from("beats").select(BEAT_SELECT).eq("status", "approved").order("published_at", { ascending: false }).limit(12),
    supabase.from("sound_kits").select(KIT_SELECT).eq("status", "approved").order("published_at", { ascending: false }).limit(6),
    supabase.rpc("top_producers", { p_limit: 10 }),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { beat_id: string }[] }),
    supabase.from("beats").select("*", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("producer_profiles").select("*", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("sound_kits").select("*", { count: "exact", head: true }).eq("status", "approved"),
  ]);
  const feat = (featured ?? []) as unknown as BeatRow[];
  const trend = (trending ?? []) as unknown as BeatRow[];
  const fresh = (latest ?? []) as unknown as BeatRow[];
  const kitRows = (kits ?? []) as unknown as KitRow[];
  const people = (musicians ?? []) as Musician[];
  const likedIds = (likes.data ?? []).map((l) => l.beat_id);
  const freshList = fresh.map(beatTrack).filter(Boolean) as Track[];
  const featList = feat.map(beatTrack).filter(Boolean) as Track[];
  const kitList = kitRows.map(kitTrack).filter(Boolean) as Track[];
  const heroBeats = (feat.length ? feat : fresh).slice(0, 3);
  const heroList = heroBeats.map(beatTrack).filter(Boolean) as Track[];

  return (
    <div className="-mt-8 space-y-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_LD) }} />
      {/* ---------- Hero ---------- */}
      <section className="relative -mx-4 overflow-hidden px-4 pt-12 pb-16 sm:pt-20">
        <div className="glow pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_70%_at_60%_40%,black_30%,transparent_85%)]" />
        <div className="ajrak pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
          <div className="animate-rise">
            <h1 className="h-display text-4xl leading-[1.05] sm:text-6xl lg:text-7xl">
              Find the beat <br className="hidden sm:block" />
              for your <span className="text-gradient">next hit.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Desi hip-hop, Punjabi, drill and Sufi fusion from producers across Pakistan. Every purchase comes with a
              licence you can prove — pay in PKR, download instantly.
            </p>
            <form action="/search" className="mt-8 flex max-w-xl items-center gap-2 rounded-full border border-line bg-panel/80 p-1.5 shadow-2xl shadow-black/40 backdrop-blur focus-within:border-saffron">
              <svg viewBox="0 0 24 24" className="ml-3 h-5 w-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input name="q" placeholder="Try “dhol drill”, “sufi”, “tabla 90 bpm”" className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-base outline-none placeholder:text-muted/70" />
              <button className="btn-primary px-6 py-3">Search</button>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>Trending:</span>
              {["desi drill", "punjabi", "sufi", "lofi", "tabla"].map((t) => (
                <Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="rounded-full border border-line px-3 py-1 hover:border-saffron hover:text-saffron">{t}</Link>
              ))}
            </div>
            <dl className="mt-10 flex gap-10">
              <Stat value={beatCount.count ?? 0} label="Beats" />
              <Stat value={producerCount.count ?? 0} label="Producers" />
              {SHOW_KITS && <Stat value={kitCount.count ?? 0} label="Sound kits" />}
            </dl>
          </div>

          {/* Stacked "now playing" cards */}
          <div className="relative mx-auto h-[420px] w-full max-w-md">
            {heroBeats.length ? (
              heroBeats.map((b, i) => {
                const t = beatTrack(b);
                const pos = ["right-0 top-0 rotate-6", "left-0 top-16 -rotate-6", "left-1/2 top-28 -translate-x-1/2 rotate-0"][i];
                return (
                  <div key={b.id} className={`absolute w-64 rounded-3xl border border-white/10 bg-panel/90 p-3 shadow-2xl shadow-black/60 backdrop-blur ${pos}`} style={{ zIndex: i + 1 }}>
                    <div className="animate-float" style={{ animationDelay: `${i * 0.8}s` }}>
                      <Link href={`/beats/${b.id}`}><Artwork path={b.artwork_path} title={b.title} className="rounded-2xl" /></Link>
                      <div className="mt-3 flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <Link href={`/beats/${b.id}`} className="block truncate font-semibold hover:text-saffron">{b.title}</Link>
                          <div className="truncate text-xs text-muted">{b.producer?.stage_name}</div>
                        </div>
                        {t && <TrackPlayButton track={t} list={heroList} />}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-muted">{b.bpm != null ? `${b.bpm} BPM` : ""}</span>
                        <span className="font-semibold text-saffron">{fromPrice(b) ? pkr(fromPrice(b)) : "Free"}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="absolute inset-0 grid place-items-center">
                <LogoMark animated className="h-48 w-48 drop-shadow-[0_20px_60px_rgba(255,139,26,0.35)]" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ---------- Genre marquee ---------- */}
      <section className="-mx-4 overflow-hidden border-y border-line bg-panel/50 py-4">
        <div className="flex w-max animate-marquee gap-3 hover:[animation-play-state:paused]">
          {[...GENRES, ...GENRES].map((g, i) => (
            <Link key={`${g.value}-${i}`} href={`/beats?genre=${g.value}`}
              className="flex items-center gap-2 rounded-full border border-line bg-ink px-5 py-2 text-sm font-semibold whitespace-nowrap text-muted transition hover:border-saffron hover:text-saffron">
              <span className="h-1.5 w-1.5 rounded-full bg-saffron" />{g.label}
            </Link>
          ))}
        </div>
      </section>

      {feat.length > 0 && (
        <Section eyebrow="Hand-picked" title="Featured" href="/beats?featured=1">
          <Rail>{feat.map((b) => <div key={b.id} className="w-44 shrink-0 snap-start sm:w-52"><BeatCard beat={b} list={featList} /></div>)}</Rail>
        </Section>
      )}

      <Section eyebrow="What artists are playing" title="Trending tracks" href="/beats?sort=popular">
        {trend.length ? (
          <TrackList beats={trend} likedIds={likedIds} userId={user?.id ?? null} />
        ) : (
          <Empty>
            No tracks yet — <Link href="/sell" className="link">upload the first one</Link>. Beats go live the moment you upload.
          </Empty>
        )}
      </Section>

      {fresh.length > 0 && (
        <Section eyebrow="Fresh off the laptop" title="New releases" href="/beats">
          <Rail>{fresh.map((b) => <div key={b.id} className="w-44 shrink-0 snap-start sm:w-52"><BeatCard beat={b} list={freshList} /></div>)}</Rail>
        </Section>
      )}

      {/* ---------- Genres ---------- */}
      <Section eyebrow="Explore" title="Browse by sound">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {GENRES.map((g, i) => (
            <Link key={g.value} href={`/beats?genre=${g.value}`}
              className={`group relative flex h-28 items-end overflow-hidden rounded-2xl border border-line bg-gradient-to-br ${GENRE_TILES[g.value] ?? "from-neutral-500/30"} to-panel p-4 transition hover:-translate-y-1 hover:border-saffron/60`}>
              <div className="absolute -top-4 -right-4 flex h-20 items-end gap-1 opacity-30 transition group-hover:opacity-60">
                {[40, 70, 100, 60, 85].map((h, j) => <span key={j} className="w-2 rounded-full bg-white" style={{ height: `${((h + i * 7) % 80) + 20}%` }} />)}
              </div>
              <span className="relative font-[family-name:var(--font-display)] text-sm font-bold">{g.label}</span>
            </Link>
          ))}
        </div>
      </Section>

      {/* ---------- Producers ---------- */}
      {people.length > 0 && (
        <Section eyebrow="The people behind the sound" title="Top producers" href="/musicians">
          <Rail>
            {people.map((m) => (
              <Link key={m.user_id} href={`/p/${m.slug}`} className="group w-40 shrink-0 snap-start rounded-3xl border border-line bg-panel p-5 text-center transition hover:-translate-y-1 hover:border-saffron/60">
                <Avatar path={m.avatar_path} name={m.stage_name} className="mx-auto h-24 w-24 text-3xl ring-2 ring-transparent transition group-hover:ring-saffron" />
                <div className="mt-3 truncate font-semibold">{m.stage_name}{m.verified && <span className="ml-1 text-teal" title="Verified">✓</span>}</div>
                <div className="truncate text-xs text-muted">{m.city ?? "Pakistan"}</div>
                <div className="mt-2 text-xs text-muted">{m.followers} followers · {m.beats} beats</div>
              </Link>
            ))}
          </Rail>
        </Section>
      )}

      {SHOW_KITS && (
      <Section eyebrow="For producers" title="Sound kits & loops" href="/kits">
        {kitRows.length ? (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
            {kitRows.map((k) => <KitCard key={k.id} kit={k} list={kitList} />)}
          </div>
        ) : (
          <Empty>Dhol one-shots, tabla loops and 808 kits from local producers — coming soon.</Empty>
        )}
      </Section>
      )}

      {/* ---------- Trust ---------- */}
      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["A licence with every beat", "Each purchase creates a PDF licence with your name and a code anyone can verify online.", "M7 3h7l5 5v13H7z M14 3v5h5 M10 13h6 M10 17h6"],
          ["Pay in PKR, your way", "Raast, bank transfer, JazzCash or Easypaisa. No dollar card, no PayPal needed.", "M3 7h18v10H3z M3 10h18 M7 14h3"],
          ["Producers you can trust", "Verified producers, reporting on every beat, and fast takedowns for stolen work.", "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 12l2 2 4-4"],
        ].map(([t, d, icon]) => (
          <div key={t} className="rounded-3xl border border-line bg-panel p-7">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-saffron/15 text-saffron">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
            </span>
            <h3 className="mt-5 font-[family-name:var(--font-display)] text-lg font-bold">{t}</h3>
            <p className="mt-2 text-sm text-muted">{d}</p>
          </div>
        ))}
      </section>

      {/* ---------- Sell CTA ---------- */}
      <section className="relative overflow-hidden rounded-[2rem] bg-saffron p-8 text-ink sm:p-12">
        <div className="pointer-events-none absolute -right-10 -bottom-16 opacity-20 mix-blend-multiply">
          <LogoMark className="h-80 w-80" />
        </div>
        <div className="relative max-w-2xl">
          <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold sm:text-5xl">Make beats? Get paid for them.</h2>
          <p className="mt-4 text-lg text-ink/75">
            Start selling in a minute — no approval. Your own store page, licence PDFs, discount codes, analytics and
            weekly payouts to JazzCash, Easypaisa or bank. Keep 80% of every sale.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/sell" className="btn bg-ink px-6 py-3 text-base text-white hover:bg-black">Start selling</Link>
            <Link href="/pricing" className="btn border border-ink/30 px-6 py-3 text-base hover:bg-ink/10">See seller plans</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="font-[family-name:var(--font-display)] text-3xl font-extrabold">{value.toLocaleString()}</dd>
      <dd className="text-xs tracking-wide text-muted uppercase">{label}</dd>
    </div>
  );
}

function Section({ eyebrow, title, href, children }: { eyebrow?: string; title: string; href?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          {eyebrow && <p className="text-xs font-semibold tracking-[0.2em] text-saffron uppercase">{eyebrow}</p>}
          <h2 className="h-display mt-1 text-2xl sm:text-3xl">{title}</h2>
        </div>
        {href && <Link href={href} className="shrink-0 rounded-full border border-line px-4 py-1.5 text-sm text-muted hover:border-saffron hover:text-saffron">See all</Link>}
      </div>
      {children}
    </section>
  );
}

function Rail({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-3xl border border-dashed border-line p-10 text-center text-muted">{children}</div>;
}
