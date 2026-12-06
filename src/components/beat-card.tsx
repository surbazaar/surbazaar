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
  producer: { stage_name: string; slug: string; founding: boolean } | null;
  beat_licences: { licence_type: string; price_pkr: number; enabled: boolean }[];
};

export const BEAT_SELECT =
  "id, title, genre, bpm, musical_key, moods, tags, plays, featured_until, preview_path, artwork_path, status, ai_generated, producer:producer_profiles!beats_producer_id_fkey(stage_name, slug, founding), beat_licences(licence_type, price_pkr, enabled)";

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
      <div className="relative flex h-1/2 items-center gap-[6%] px-[18%]">
        {bars.map((h, i) => (
          <span key={i} className="w-[7%] rounded-full bg-saffron/80" style={{ height: `${h}%` }} />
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
      <div className="mt-0.5 text-xs font-semibold text-saffron">{price ? pkr(price) : hasFree ? "Free" : ""}</div>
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
