import Link from "next/link";
import { Artwork, BEAT_SELECT, BeatTile, beatTrack, fromPrice, type BeatRow } from "@/components/beat-card";
import { FilterMenu, Rail, Toast } from "@/components/discover";
import { EmptyState } from "@/components/page-header";
import type { Track } from "@/components/player";
import { TrackList } from "@/components/track-list";
import { getSession } from "@/lib/auth";
import { GENRES, INSTRUMENTS, KEYS, LICENCES, MOODS, SHOW_KITS, genreLabel, type LicenceType } from "@/lib/constants";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  // Filtered / shuffled versions of the feed are endless duplicates: keep them out of search engines.
  const filtered = Object.values(sp).some((v) => v !== undefined && v !== "");
  return { title: "Feed", alternates: { canonical: "/feed" }, ...(filtered ? { robots: { index: false, follow: false } } : {}) };
}

type SP = {
  c?: string; tag?: string; genre?: string; mood?: string; inst?: string; key?: string; bpm?: string;
  price?: string; lic?: string; range?: string; view?: string; liked?: string; shuffle?: string; welcome?: string;
};

const CATS: { id: string; label: string; href?: string; icon: React.ReactNode }[] = [
  { id: "new", label: "New & Notable", icon: <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Zm13-3a5 5 0 0 1 0 8m2.5-10.5a8.5 8.5 0 0 1 0 13" /> },
  { id: "for-you", label: "For You", icon: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill="currentColor" /> },
  { id: "top", label: "Top Charts", icon: <path d="M6 20V10m6 10V4m6 16v-7" strokeWidth="3" /> },
  { id: "exclusive", label: "Exclusive Only", icon: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /></> },
  { id: "under", label: "Under PKR 1,000", icon: <path d="M20 12.5 12.5 20a1.5 1.5 0 0 1-2.1 0L4 13.6V4h9.6l6.4 6.4a1.5 1.5 0 0 1 0 2.1ZM8 8h.01" /> },
  { id: "free", label: "Free Beats", icon: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /> },
  { id: "following", label: "Following", icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 4.5a3.5 3.5 0 0 1 0 7M19 20a6 6 0 0 0-2.5-4.9" /></> },
  ...(SHOW_KITS ? [{ id: "kits", label: "Sound Kits", href: "/kits", icon: <path d="M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4" /> }] : []),
];

const RANGES: [string, string, number][] = [["", "All time", 0], ["today", "Today", 1], ["week", "This week", 7], ["month", "This month", 30]];
const PRICES: [string, string, (p: number | null, free: boolean) => boolean][] = [
  ["free", "Free", (_p, f) => f],
  ["u1000", "Under PKR 1,000", (p) => p != null && p < 1000],
  ["1000-3000", "PKR 1,000 – 3,000", (p) => p != null && p >= 1000 && p <= 3000],
  ["3000+", "PKR 3,000+", (p) => p != null && p > 3000],
];
const BPMS: [string, string, number, number][] = [["0-80", "Under 80", 0, 79], ["80-100", "80 – 100", 80, 100], ["100-120", "100 – 120", 100, 120], ["120-140", "120 – 140", 120, 140], ["140-999", "140+", 140, 999]];

/** Start of the "today / this week / this month" window. Kept outside the component so render stays pure. */
function sinceIso(days: number) {
  return days ? new Date(Date.now() - days * 86400000).toISOString() : null;
}

export default async function FeedPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const cat = CATS.some((c) => c.id === sp.c && !c.href) ? sp.c! : "for-you";
  const view = sp.view === "list" ? "list" : "grid";
  const range = RANGES.find((r) => r[0] === sp.range) ?? RANGES[0];
  const since = sinceIso(range[2]);
  const { supabase, user } = await getSession();

  const [{ data: poolData }, { data: me }, { data: follows }, { data: likes }, chart] = await Promise.all([
    supabase.from("beats").select(`${BEAT_SELECT}, instruments, published_at, producer_id`).eq("status", "approved").order("published_at", { ascending: false }).limit(400),
    user ? supabase.from("profiles").select("fav_genres, fav_tags").eq("id", user.id).single() : Promise.resolve({ data: null }),
    user ? supabase.from("follows").select("producer_id").eq("follower_id", user.id) : Promise.resolve({ data: [] as { producer_id: string }[] }),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { beat_id: string }[] }),
    since ? supabase.rpc("chart_plays", { p_since: since, p_limit: 400 }) : Promise.resolve({ data: null }),
  ]);
  const pool = (poolData ?? []) as unknown as BeatRow[];
  const favGenres = (me?.fav_genres ?? []) as string[];
  const favTags = ((me?.fav_tags ?? []) as string[]).map((t) => t.toLowerCase());
  const followIds = new Set((follows ?? []).map((f) => f.producer_id));
  const likedIds = (likes ?? []).map((l) => l.beat_id);
  const liked = new Set(likedIds);
  const chartPlays = new Map(((chart.data ?? []) as { beat_id: string; plays: number }[]).map((r) => [r.beat_id, Number(r.plays)]));

  const isFree = (b: BeatRow) => b.beat_licences.some((l) => l.licence_type === "free" && l.enabled);
  const paidTypes = (b: BeatRow) => b.beat_licences.filter((l) => l.enabled && l.licence_type !== "free").map((l) => l.licence_type);
  const newest = (a: BeatRow, b: BeatRow) => (b.published_at ?? "").localeCompare(a.published_at ?? "");
  const byPlays = (a: BeatRow, b: BeatRow) => (b.plays ?? 0) - (a.plays ?? 0);
  const score = (b: BeatRow) =>
    (favGenres.includes(b.genre) ? 3 : 0) +
    (b.tags ?? []).filter((t) => favTags.includes(t.toLowerCase())).length * 2 +
    (b.producer_id && followIds.has(b.producer_id) ? 3 : 0);
  // Verified sellers get a small boost wherever we rank.
  const boost = (b: BeatRow) => (b.producer?.verified ? 1 : 0);

  // Each category's list before the user's filters (also used for the circle artwork).
  const base: Record<string, BeatRow[]> = {
    new: [...pool].sort(newest),
    "for-you": (() => {
      const matched = pool.filter((b) => score(b) > 0).sort((a, b) => score(b) + boost(b) - score(a) - boost(a) || byPlays(a, b));
      return matched.length ? matched : [...pool].sort((a, b) => boost(b) - boost(a) || byPlays(a, b));
    })(),
    top: since ? pool.filter((b) => chartPlays.has(b.id)).sort((a, b) => chartPlays.get(b.id)! - chartPlays.get(a.id)!) : [...pool].sort(byPlays),
    exclusive: pool.filter((b) => { const t = paidTypes(b); return t.length > 0 && t.every((x) => x === "exclusive"); }).sort(newest),
    under: pool.filter((b) => { const p = fromPrice(b); return p != null && p < 1000; }).sort((a, b) => boost(b) - boost(a) || byPlays(a, b)),
    free: pool.filter(isFree).sort((a, b) => boost(b) - boost(a) || byPlays(a, b)),
    following: pool.filter((b) => b.producer_id && followIds.has(b.producer_id)).sort(newest),
  };
  const forYouFallback = !pool.some((b) => score(b) > 0);

  let list = base[cat];
  if (since && cat !== "top") list = list.filter((b) => (b.published_at ?? "") >= since);
  const tag = sp.tag?.toLowerCase().trim();
  if (tag) list = list.filter((b) => (b.tags ?? []).some((t) => t.toLowerCase().includes(tag)) || b.title.toLowerCase().includes(tag));
  if (sp.genre) list = list.filter((b) => b.genre === sp.genre);
  if (sp.mood) list = list.filter((b) => b.moods.includes(sp.mood!));
  if (sp.inst) list = list.filter((b) => (b.instruments ?? []).includes(sp.inst!));
  if (sp.key) list = list.filter((b) => b.musical_key === sp.key);
  const bpm = BPMS.find((x) => x[0] === sp.bpm);
  if (bpm) list = list.filter((b) => b.bpm != null && b.bpm >= bpm[2] && b.bpm <= bpm[3]);
  const price = PRICES.find((x) => x[0] === sp.price);
  if (price) list = list.filter((b) => price[2](fromPrice(b), isFree(b)));
  if (sp.lic) list = list.filter((b) => b.beat_licences.some((l) => l.enabled && l.licence_type === sp.lic));
  if (sp.liked) list = list.filter((b) => liked.has(b.id));
  const shown = list.slice(0, 60);
  const tracks = shown.map(beatTrack).filter(Boolean) as Track[];

  // Tag chips: the user's own tags first, then the most used tags on live beats.
  const counts = new Map<string, number>();
  for (const b of pool) for (const t of b.tags ?? []) counts.set(t.toLowerCase(), (counts.get(t.toLowerCase()) ?? 0) + 1);
  const allTags = [...new Set([...favTags, ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t), ...favGenres.map((g) => genreLabel(g).toLowerCase())])];
  const shift = allTags.length ? (Number(sp.shuffle) || 0) * 12 % allTags.length : 0;
  const tagChips = [...allTags.slice(shift), ...allTags.slice(0, shift)].slice(0, 12)
    .map((t) => ({ key: `t:${t}`, label: t, on: tag === t, patch: { tag: tag === t ? undefined : t } as Partial<SP> }));
  const genreChips = GENRES.filter((g) => g.value !== "other")
    .map((g) => ({ key: `g:${g.value}`, label: g.label.toLowerCase(), on: sp.genre === g.value, patch: { genre: sp.genre === g.value ? undefined : g.value } as Partial<SP> }));
  const chips = [...tagChips, ...genreChips].slice(0, Math.max(12, tagChips.length));

  const link = (patch: Partial<SP>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, welcome: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
    const q = u.toString();
    return q ? `/feed?${q}` : "/feed";
  };
  const opt = (key: keyof SP, items: [string, string][]) => [
    { href: link({ [key]: undefined }), label: "Any", on: !sp[key] },
    ...items.map(([v, l]) => ({ href: link({ [key]: v }), label: l, on: sp[key] === v })),
  ];
  const activeFilters = (["tag", "genre", "mood", "inst", "key", "bpm", "price", "lic", "liked", "range"] as const).filter((k) => sp[k]);
  const catLabel = CATS.find((c) => c.id === cat)!.label;

  return (
    <div className="space-y-8">
      {/* Category circles */}
      <section>
        <div className="mb-5 flex items-end justify-between gap-4">
          <h1 className="h-display text-3xl sm:text-4xl">{catLabel}</h1>
          {user
            ? <Link href="/onboarding?edit=1" className="text-sm text-muted hover:text-saffron">Edit my taste</Link>
            : <Link href="/signup?next=/feed" className="btn-primary">Personalise my feed</Link>}
        </div>
        <Rail>
          {CATS.map((c) => {
            const on = c.id === cat;
            const cover = c.href ? null : base[c.id]?.find((b) => b.artwork_path);
            return (
              <Link key={c.id} rel="nofollow" href={c.href ?? link({ c: c.id === "for-you" ? undefined : c.id, tag: undefined })} scroll={false}
                className={`group flex w-32 shrink-0 flex-col items-center gap-3 rounded-2xl border px-2 pt-4 pb-3 transition sm:w-40 ${on ? "border-saffron bg-saffron/[0.08] shadow-[0_0_0_1px_rgb(255_139_26/0.4),0_20px_50px_-25px_rgb(255_139_26/0.6)]" : "border-transparent hover:bg-white/[0.04]"}`}>
                <span className={`relative grid h-20 w-20 place-items-center overflow-hidden rounded-full ring-2 transition sm:h-24 sm:w-24 ${on ? "ring-saffron" : "ring-white/10 group-hover:ring-white/30"}`}>
                  {cover ? <Artwork path={cover.artwork_path} title={cover.title} className="absolute inset-0 h-full scale-110 opacity-60" /> : <span className="glow absolute inset-0 opacity-80" />}
                  <span className="absolute inset-0 bg-black/45" />
                  <svg viewBox="0 0 24 24" className={`relative h-8 w-8 ${on ? "text-saffron" : "text-white"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{c.icon}</svg>
                </span>
                <span className={`text-center text-sm font-semibold ${on ? "text-sand" : "text-muted group-hover:text-sand"}`}>{c.label}</span>
              </Link>
            );
          })}
        </Rail>
      </section>

      {/* Tag chips */}
      <section className="flex items-center gap-2">
        <form action="/feed" className="relative shrink-0">
          {Object.entries({ ...sp, tag: undefined, welcome: undefined }).filter(([, v]) => v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v as string} />)}
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input name="tag" defaultValue={sp.tag} placeholder="Search for tags" className="w-44 rounded-full border border-white/10 bg-white/[0.05] py-2 pr-3 pl-9 text-sm outline-none placeholder:text-muted/70 focus:border-saffron sm:w-52" />
        </form>
        <span className="h-6 w-px shrink-0 bg-white/10" />
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {chips.map((c) => (
            <Link key={c.key} rel="nofollow" href={link(c.patch)} scroll={false}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition ${c.on ? "bg-saffron text-ink" : "bg-white/[0.07] text-sand hover:bg-white/[0.14]"}`}>{c.label}</Link>
          ))}
        </div>
        <Link rel="nofollow" href={link({ shuffle: String((Number(sp.shuffle) || 0) + 1) })} scroll={false}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-sm font-semibold hover:border-saffron hover:text-saffron">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15m0 5v-5h5" /></svg>
          Refresh
        </Link>
      </section>

      {/* Filters */}
      <section className="flex flex-wrap items-center gap-1 border-b border-white/[0.06] pb-4">
        <FilterMenu label={range[1]} options={RANGES.map(([v, l]) => ({ href: link({ range: v || undefined }), label: l, on: (sp.range ?? "") === v }))} />
        <span className="mx-1 h-5 w-px bg-white/10" />
        <FilterMenu label="Genre" value={sp.genre ? genreLabel(sp.genre) : undefined} options={opt("genre", GENRES.map((g) => [g.value, g.label]))} />
        <FilterMenu label="Licence" value={sp.lic ? LICENCES[sp.lic as LicenceType]?.name : undefined} options={opt("lic", (["basic", "premium", "unlimited", "exclusive", "free"] as LicenceType[]).map((t) => [t, LICENCES[t].name]))} />
        <FilterMenu label="Price" value={price?.[1]} options={opt("price", PRICES.map(([v, l]) => [v, l]))} />
        <FilterMenu label="Mood" value={sp.mood} options={opt("mood", MOODS.map((m) => [m, m]))} />
        <FilterMenu label="BPM" value={bpm?.[1]} options={opt("bpm", BPMS.map(([v, l]) => [v, l]))} />
        <FilterMenu label="Instruments" value={sp.inst} wide options={opt("inst", INSTRUMENTS.map((m) => [m, m]))} />
        <FilterMenu label="Key" value={sp.key} options={opt("key", KEYS.map((k) => [k, k]))} />
        <div className="ml-auto flex items-center gap-2">
          {activeFilters.length > 0 && <Link rel="nofollow" href={link({ tag: undefined, genre: undefined, mood: undefined, inst: undefined, key: undefined, bpm: undefined, price: undefined, lic: undefined, liked: undefined, range: undefined })} scroll={false} className="text-sm text-muted hover:text-henna">Clear filters</Link>}
          {user && <Link rel="nofollow" href={link({ liked: sp.liked ? undefined : "1" })} scroll={false} title="Only liked tracks" aria-label="Only liked tracks" aria-pressed={!!sp.liked}
            className={`grid h-9 w-9 place-items-center rounded-full border transition ${sp.liked ? "border-saffron bg-saffron text-ink" : "border-white/10 text-sand hover:border-saffron hover:text-saffron"}`}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill={sp.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>
          </Link>}
          <div className="flex overflow-hidden rounded-lg border border-white/10">
            {(["list", "grid"] as const).map((v) => (
              <Link key={v} rel="nofollow" href={link({ view: v === "grid" ? undefined : "list" })} scroll={false} aria-label={`${v} view`} aria-pressed={view === v}
                className={`grid h-9 w-10 place-items-center transition ${view === v ? "bg-white/[0.12] text-sand" : "text-muted hover:text-sand"}`}>
                {v === "list"
                  ? <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
                  : <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {cat === "for-you" && (favGenres.length > 0 || favTags.length > 0) && (
        <p className="-mt-4 text-xs text-muted">
          {forYouFallback ? "Nothing matches your taste yet, so here's what's trending. " : "Picked from "}
          {!forYouFallback && [...favGenres.map(genreLabel), ...favTags.slice(0, 4).map((t) => `#${t}`)].join(", ")}
        </p>
      )}

      {/* Results */}
      {shown.length ? (
        view === "grid" ? (
          <div className="grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {shown.map((b) => <BeatTile key={b.id} beat={b} list={tracks} />)}
          </div>
        ) : (
          <TrackList beats={shown} likedIds={likedIds} userId={user?.id ?? null} />
        )
      ) : cat === "following" && !user ? (
        <EmptyState title="Sign in to see who you follow" href="/login?next=/feed?c=following" cta="Sign in">New beats from producers you follow show up here.</EmptyState>
      ) : cat === "following" && followIds.size === 0 ? (
        <EmptyState title="You're not following anyone yet" href="/musicians" cta="Find musicians">Follow producers to see their new beats here.</EmptyState>
      ) : (
        <EmptyState title="Nothing matches yet" href={activeFilters.length ? link({ tag: undefined, genre: undefined, mood: undefined, inst: undefined, key: undefined, bpm: undefined, price: undefined, lic: undefined, liked: undefined, range: undefined }) : "/beats"} cta={activeFilters.length ? "Clear filters" : "Browse all tracks"}>
          {cat === "top" && since ? "No plays in this period yet — try All time." : "Try another category or loosen the filters."}
        </EmptyState>
      )}
      {list.length > shown.length && (
        <p className="text-center text-sm text-muted">Showing top {shown.length} of {list.length}. <Link href={`/beats`} className="link">Browse all tracks</Link></p>
      )}

      {sp.welcome && <Toast message="Your feed is ready — tuned to your taste 🎧" clearHref={link({})} />}
    </div>
  );
}
