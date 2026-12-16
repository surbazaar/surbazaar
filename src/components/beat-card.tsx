import Link from "next/link";
import { genreLabel } from "@/lib/constants";
import { pkr, publicUrl } from "@/lib/utils";
import { TrackPlayButton, type Track } from "./player";

export type BeatRow = {
  id: string;
  title: string;
  genre: string;
  bpm: number | null;
  musical_key: string | null;
  moods: string[];
  tags?: string[];
  preview_path: string | null;
  artwork_path: string | null;
  status: string;
  ai_generated: boolean;
  plays?: number;
  featured_until?: string | null;
  producer: { stage_name: string; slug: string; founding: boolean; verified?: boolean } | null;
  instruments?: string[];
  published_at?: string | null;
  producer_id?: string;
  beat_licences: { licence_type: string; price_pkr: number; enabled: boolean }[];
};

export const BEAT_SELECT =
  "id, title, genre, bpm, musical_key, moods, tags, plays, featured_until, preview_path, artwork_path, status, ai_generated, producer:producer_profiles!beats_producer_id_fkey(stage_name, slug, founding, verified), beat_licences(licence_type, price_pkr, enabled)";

export type KitRow = {
  id: string;
  title: string;
  kit_type: string;
  genre: string | null;
  price_pkr: number;
  artwork_path: string | null;
  preview_path: string | null;
  plays?: number;
  producer: { stage_name: string; slug: string } | null;
};

export const KIT_SELECT =
  "id, title, kit_type, genre, price_pkr, artwork_path, preview_path, plays, producer:producer_profiles!sound_kits_producer_id_fkey(stage_name, slug)";

export const KIT_TYPES: Record<string, string> = {
  drum_kit: "Drum kit", loop_kit: "Loop kit", one_shots: "One-shots", midi_kit: "MIDI kit",
  presets: "Presets", vocal_pack: "Vocal pack", other: "Other",
};

export function fromPrice(b: BeatRow) {
  const paid = b.beat_licences.filter((l) => l.enabled && l.price_pkr > 0).map((l) => l.price_pkr);
  return paid.length ? Math.min(...paid) : null;
}

export function beatTrack(b: BeatRow): Track | null {
  const src = publicUrl(b.preview_path);
  if (!src) return null;
  return { id: b.id, title: b.title, producer: b.producer?.stage_name ?? "", src, artwork: publicUrl(b.artwork_path), kind: "beat" };
}

export function kitTrack(k: KitRow): Track | null {
  const src = publicUrl(k.preview_path);
  if (!src) return null;
  return { id: k.id, title: k.title, producer: k.producer?.stage_name ?? "", src, artwork: publicUrl(k.artwork_path), kind: "kit" };
}

export function Artwork({ path, title, className = "" }: { path: string | null; title: string; className?: string }) {
  const url = publicUrl(path);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`aspect-square w-full object-cover ${className}`} />;
  }
  // Generated cover in brand colours: angle and bar heights come from the title so each beat looks different.
  const seed = [...title].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) >>> 0, 7);
  const angle = seed % 360;
  const bars = Array.from({ length: 9 }, (_, i) => 25 + (((seed >> (i * 3)) & 7) * 9));
  return (
    <div
      className={`relative grid aspect-square w-full place-items-center overflow-hidden ${className}`}
      style={{ background: `linear-gradient(${angle}deg, #1d1d1d, #0b0b0b 55%, #2a1504)` }}
    >
      <div className="absolute inset-0 ajrak opacity-60" />
      <div className="absolute inset-x-[18%] top-[26%] bottom-[30%] flex items-center justify-between">
        {bars.map((h, i) => (
          <span key={i} className="w-[7%] rounded-full bg-gradient-to-t from-saffron-dim to-saffron" style={{ height: `${h}%` }} />
        ))}
      </div>
      <span className="absolute bottom-[8%] left-[8%] max-w-[84%] truncate font-[family-name:var(--font-display)] text-[clamp(10px,4cqw,16px)] font-bold text-white/80">
        {title}
      </span>
    </div>
  );
}

/** Square card used in "New & notable" rows and grids. */
export function BeatCard({ beat, list }: { beat: BeatRow; list?: Track[] }) {
  const price = fromPrice(beat);
  const hasFree = beat.beat_licences.some((l) => l.licence_type === "free" && l.enabled);
  const track = beatTrack(beat);
  return (
    <div className="group min-w-0">
      <div className="relative overflow-hidden rounded-xl border border-line">
        <Link href={`/beats/${beat.id}`}>
          <Artwork path={beat.artwork_path} title={beat.title} className="transition duration-300 group-hover:scale-105" />
        </Link>
        {track && (
          <div className="absolute right-2 bottom-2 opacity-0 transition group-hover:opacity-100 max-sm:opacity-100">
            <TrackPlayButton track={track} list={list} />
          </div>
        )}
        {beat.status === "sold_exclusive" && (
          <span className="absolute top-2 left-2 rounded-full bg-henna px-2 py-0.5 text-[10px] font-bold text-ink">SOLD</span>
        )}
      </div>
      <Link href={`/beats/${beat.id}`} className="mt-2 block truncate text-sm font-semibold hover:text-saffron">{beat.title}</Link>
      {beat.producer && (
        <Link href={`/p/${beat.producer.slug}`} className="block truncate text-xs text-muted hover:text-sand">{beat.producer.stage_name}</Link>
      )}
      <div className="mt-0.5 text-xs font-semibold text-saffron">{price ? pkr(price) : hasFree ? "Free" : ""}{price && hasFree ? <span className="font-normal text-muted"> · free download</span> : null}</div>
    </div>
  );
}

/** BeatStars-style grid tile: artwork with hover play, title, producer, price + free download buttons. */
export function BeatTile({ beat, list }: { beat: BeatRow; list?: Track[] }) {
  const price = fromPrice(beat);
  const hasFree = beat.beat_licences.some((l) => l.licence_type === "free" && l.enabled);
  const track = beatTrack(beat);
  return (
    <div className="group min-w-0 rounded-2xl p-2.5 transition duration-200 hover:bg-white/[0.04]">
      <div className="relative overflow-hidden rounded-xl ring-1 ring-white/[0.06]">
        <Link href={`/beats/${beat.id}`} aria-label={beat.title}>
          <Artwork path={beat.artwork_path} title={beat.title} className="transition duration-500 group-hover:scale-[1.04]" />
        </Link>
        <div className="pointer-events-none absolute inset-0 bg-black/0 transition group-hover:bg-black/35" />
        {track && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 scale-90 opacity-0 transition group-hover:scale-100 group-hover:opacity-100 max-sm:opacity-100">
            <TrackPlayButton track={track} list={list} size="lg" />
          </div>
        )}
        {beat.status === "sold_exclusive" && (
          <span className="absolute top-2 left-2 rounded-full bg-henna px-2 py-0.5 text-[10px] font-bold text-ink">SOLD</span>
        )}
      </div>
      <Link href={`/beats/${beat.id}`} className="mt-3 block truncate text-[15px] font-bold hover:text-saffron">{beat.title}</Link>
      {beat.producer && (
        <Link href={`/p/${beat.producer.slug}`} className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted hover:text-sand">
          <span className="truncate">{beat.producer.stage_name}</span>
          {beat.producer.verified && (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-saffron" aria-label="Verified" fill="currentColor"><path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.8.9 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.8-.9-2.8 2.5-1.7.9-2.9 3 .2z" /><path d="m8.5 12.2 2.3 2.3 4.7-4.7" fill="none" stroke="#0b0b0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          )}
        </Link>
      )}
      <div className="mt-3 flex gap-2">
        <Link href={`/beats/${beat.id}`} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-saffron/70 text-sm font-bold text-sand transition hover:bg-saffron hover:text-ink">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0" /></svg>
          {price ? pkr(price) : hasFree ? "Free" : "View"}
        </Link>
        {hasFree && (
          <Link href={`/beats/${beat.id}#free`} title="Free download" aria-label="Free download" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/15 text-sand transition hover:border-saffron hover:text-saffron">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
          </Link>
        )}
      </div>
    </div>
  );
}

export function KitCard({ kit, list }: { kit: KitRow; list?: Track[] }) {
  const track = kitTrack(kit);
  return (
    <div className="group min-w-0">
      <div className="relative overflow-hidden rounded-xl border border-line">
        <Link href={`/kits/${kit.id}`}>
          <Artwork path={kit.artwork_path} title={kit.title} className="transition duration-300 group-hover:scale-105" />
        </Link>
        {track && (
          <div className="absolute right-2 bottom-2 opacity-0 transition group-hover:opacity-100 max-sm:opacity-100">
            <TrackPlayButton track={track} list={list} />
          </div>
        )}
        <span className="absolute top-2 left-2 rounded-full bg-ink/80 px-2 py-0.5 text-[10px] font-semibold text-sand">
          {KIT_TYPES[kit.kit_type] ?? "Kit"}
        </span>
      </div>
      <Link href={`/kits/${kit.id}`} className="mt-2 block truncate text-sm font-semibold hover:text-saffron">{kit.title}</Link>
      {kit.producer && (
        <Link href={`/p/${kit.producer.slug}`} className="block truncate text-xs text-muted hover:text-sand">{kit.producer.stage_name}</Link>
      )}
      <div className="mt-0.5 text-xs font-semibold text-saffron">{kit.price_pkr ? pkr(kit.price_pkr) : "Free"}</div>
    </div>
  );
}

export function genreText(g: string) {
  return genreLabel(g);
}
