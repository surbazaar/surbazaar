"use client";

import Link from "next/link";
import { genreLabel } from "@/lib/constants";
import { pkr, publicUrl } from "@/lib/utils";
import { type BeatRow, beatTrack, fromPrice } from "./beat-card";
import { type Track, usePlayer } from "./player";
import { LikeButton } from "./social";

/** BeatStars-style track list: number, artwork with play, title/producer, BPM, key, tags, like, price. */
export function TrackList({ beats, likedIds = [], userId = null, numbered = true }: {
  beats: BeatRow[]; likedIds?: string[]; userId?: string | null; numbered?: boolean;
}) {
  const { current, playing, playList, addToQueue } = usePlayer();
  const tracks = beats.map(beatTrack).filter(Boolean) as Track[];
  const liked = new Set(likedIds);

  if (!beats.length) return null;
  return (
    <div className="divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-panel">
      {beats.map((b, i) => {
        const t = beatTrack(b);
        const active = current?.id === b.id;
        const price = fromPrice(b);
        const art = publicUrl(b.artwork_path);
        const featured = b.featured_until && new Date(b.featured_until) > new Date();
        return (
          <div key={b.id} className={`group flex min-w-0 items-center gap-2 px-2.5 sm:gap-3 sm:px-3 py-2.5 transition hover:bg-panel-2 ${active ? "bg-panel-2" : ""}`}>
            {numbered && <span className={`hidden w-6 text-right text-sm tabular-nums sm:block ${active ? "text-saffron" : "text-muted"}`}>{i + 1}</span>}
            <button
              type="button"
              disabled={!t}
              onClick={() => t && playList(tracks, tracks.findIndex((x) => x.id === b.id))}
              aria-label={active && playing ? "Pause" : "Play"}
              className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-panel-2"
            >
              {art ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={art} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="ajrak block h-full w-full" />
              )}
              <span className={`absolute inset-0 grid place-items-center bg-ink/60 text-saffron transition ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                {active && playing ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" /></svg>
                )}
              </span>
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Link href={`/beats/${b.id}`} className={`min-w-0 truncate font-semibold hover:text-saffron ${active ? "text-saffron" : ""}`}>{b.title}</Link>
                {featured && <span className="rounded-full bg-saffron/15 px-1.5 text-[10px] font-bold text-saffron">FEATURED</span>}
                {b.status === "sold_exclusive" && <span className="rounded-full bg-henna/20 px-1.5 text-[10px] font-bold text-henna">SOLD</span>}
              </div>
              {b.producer && <Link href={`/p/${b.producer.slug}`} className="block truncate text-xs text-muted hover:text-sand">{b.producer.stage_name}</Link>}
            </div>

            <div className="hidden w-20 text-xs text-muted lg:block">{b.bpm != null ? `${b.bpm} BPM` : ""}</div>
            <div className="hidden w-24 truncate text-xs text-muted lg:block">{b.musical_key ?? ""}</div>
            <div className="hidden w-48 gap-1 overflow-hidden md:flex">
              <Link href={`/beats?genre=${b.genre}`} className="badge shrink-0 hover:border-saffron">{genreLabel(b.genre)}</Link>
              {(b.tags ?? []).slice(0, 2).map((tag) => (
                <Link key={tag} href={`/beats?q=${encodeURIComponent(tag)}`} className="badge shrink-0 truncate hover:border-saffron">#{tag}</Link>
              ))}
            </div>

            {t && (
              <button type="button" onClick={() => addToQueue(t)} title="Add to queue" aria-label="Add to queue"
                className="hidden p-1.5 text-muted hover:text-sand sm:block">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h13M3 12h13M3 18h8M19 15v6M16 18h6" /></svg>
              </button>
            )}
            <LikeButton beatId={b.id} userId={userId} liked={liked.has(b.id)} compact />
            <Link href={`/beats/${b.id}`} className="btn-primary shrink-0 px-3 py-1.5 text-xs">
              {b.status === "sold_exclusive" ? "View" : price ? pkr(price) : "Free"}
            </Link>
          </div>
        );
      })}
    </div>
  );
}
