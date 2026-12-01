import Link from "next/link";
import { BEAT_SELECT, type BeatRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
import { getSession } from "@/lib/auth";
import { GENRES, INSTRUMENTS, KEYS, MOODS, genreLabel } from "@/lib/constants";

export const metadata = { title: "Tracks" };
const PAGE = 30;

type SP = { q?: string; genre?: string; mood?: string; instrument?: string; key?: string; bpm_min?: string; bpm_max?: string; sort?: string; page?: string; featured?: string };

export default async function BeatsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const { supabase, user } = await getSession();

  let q = supabase.from("beats").select(BEAT_SELECT, { count: "exact" }).eq("status", "approved");
  if (sp.q?.trim()) q = q.textSearch("search", sp.q.trim(), { type: "websearch", config: "simple" });
  if (sp.genre) q = q.eq("genre", sp.genre);
  if (sp.mood) q = q.contains("moods", [sp.mood]);
  if (sp.instrument) q = q.contains("instruments", [sp.instrument]);
  if (sp.key) q = q.eq("musical_key", sp.key);
  if (Number(sp.bpm_min)) q = q.gte("bpm", Number(sp.bpm_min));
  if (Number(sp.bpm_max)) q = q.lte("bpm", Number(sp.bpm_max));
  if (sp.featured) q = q.gt("featured_until", new Date().toISOString());
  q = sp.sort === "popular" ? q.order("plays", { ascending: false }) : q.order("published_at", { ascending: false });
  const [{ data, count }, likes] = await Promise.all([
    q.range((page - 1) * PAGE, page * PAGE - 1),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { beat_id: string }[] }),
  ]);
  const beats = (data ?? []) as unknown as BeatRow[];
  const pages = Math.ceil((count ?? 0) / PAGE);

  const link = (patch: Partial<SP>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, page: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/beats?${u}`;
  };
  const active = Object.entries(sp).filter(([k, v]) => v && !["page", "sort"].includes(k));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl">Tracks</h1>
          <p className="mt-1 text-sm text-muted">{count ?? 0} tracks{sp.genre ? ` in ${genreLabel(sp.genre)}` : ""}</p>
        </div>
        <div className="flex gap-2 text-sm">
          <Link href={link({ sort: undefined })} className={sp.sort !== "popular" ? "btn-primary" : "btn-ghost"}>Newest</Link>
          <Link href={link({ sort: "popular" })} className={sp.sort === "popular" ? "btn-primary" : "btn-ghost"}>Most played</Link>
        </div>
      </div>

      {/* Filter bar */}
      <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_repeat(4,1fr)_auto_auto]">
        <input name="q" defaultValue={sp.q} placeholder="Search title or tag" className="input" aria-label="Search" />
        <Select name="genre" label="Genre" value={sp.genre} options={GENRES.map((g) => [g.value, g.label])} />
        <Select name="mood" label="Mood" value={sp.mood} options={MOODS.map((m) => [m, m])} />
        <Select name="instrument" label="Instrument" value={sp.instrument} options={INSTRUMENTS.map((m) => [m, m])} />
        <Select name="key" label="Key" value={sp.key} options={KEYS.map((m) => [m, m])} />
        <div className="flex gap-2">
          <input name="bpm_min" type="number" min={40} max={250} placeholder="BPM min" defaultValue={sp.bpm_min} className="input w-24" aria-label="BPM min" />
          <input name="bpm_max" type="number" min={40} max={250} placeholder="max" defaultValue={sp.bpm_max} className="input w-20" aria-label="BPM max" />
        </div>
        {sp.sort && <input type="hidden" name="sort" value={sp.sort} />}
        <div className="flex gap-2">
          <button className="btn-primary">Filter</button>
          <Link href="/beats" className="btn-ghost">Reset</Link>
        </div>
      </form>

      {active.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {active.map(([k, v]) => (
            <Link key={k} href={link({ [k]: undefined })} className="badge border-saffron/50 text-saffron hover:border-henna hover:text-henna">
              {k === "genre" ? genreLabel(v as string) : k === "featured" ? "Featured" : `${k.replace("_", " ")}: ${v}`} ✕
            </Link>
          ))}
        </div>
      )}

      {beats.length ? (
        <TrackList beats={beats} likedIds={(likes.data ?? []).map((l) => l.beat_id)} userId={user?.id ?? null} />
      ) : (
        <div className="card p-10 text-center text-muted">No tracks match these filters yet.</div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && <Link href={link({ page: String(page - 1) })} className="btn-ghost">Previous</Link>}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages && <Link href={link({ page: String(page + 1) })} className="btn-ghost">Next</Link>}
        </div>
      )}
    </div>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value?: string; options: string[][] }) {
  return (
    <select name={name} defaultValue={value ?? ""} className="input" aria-label={label}>
      <option value="">{label}: any</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
