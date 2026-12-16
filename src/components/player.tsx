"use client";

import { track } from "@/lib/track";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export type Track = {
  id: string;
  title: string;
  producer: string;
  src: string;
  artwork?: string | null;
  kind?: "beat" | "kit" | "sample";
  href?: string;
};

type Loop = "off" | "all" | "one";

type Ctx = {
  current: Track | null;
  playing: boolean;
  queue: Track[];
  toggle: (t: Track) => void;
  playList: (list: Track[], index: number) => void;
  addToQueue: (t: Track) => void;
  next: () => void;
  prev: () => void;
  getAudio: () => HTMLAudioElement | null;
};

// One shared <audio> element for the whole app, created lazily in the browser.
let audioEl: HTMLAudioElement | null = null;
function getAudio() {
  if (typeof window === "undefined") return null;
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.preload = "none";
  }
  return audioEl;
}

const PlayerContext = createContext<Ctx>({
  current: null, playing: false, queue: [], toggle: () => {}, playList: () => {}, addToQueue: () => {},
  next: () => {}, prev: () => {}, getAudio,
});
export const usePlayer = () => useContext(PlayerContext);

const hrefOf = (t: Track) => t.href ?? (t.kind === "kit" ? `/kits/${t.id}` : `/beats/${t.id}`);
const fmt = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loop, setLoop] = useState<Loop>("off");
  const [volume, setVolume] = useState(0.9);
  const [showQueue, setShowQueue] = useState(false);
  const counted = useRef<Set<string>>(new Set());
  const state = useRef({ queue, index, loop });
  useEffect(() => {
    state.current = { queue, index, loop };
  }, [queue, index, loop]);

  const current = index >= 0 ? (queue[index] ?? null) : null;

  const start = useCallback(
    (t: Track) => {
      const audio = getAudio();
      if (!audio) return;
      audio.src = t.src;
      audio.play().catch(() => {});
      const key = `${t.kind ?? "beat"}:${t.id}`;
      if (t.kind !== "sample" && !counted.current.has(key)) {
        counted.current.add(key);
        track("play_preview", { item_id: t.id, item_name: t.title, item_category: t.kind ?? "beat", producer: t.producer });
        const sb = createClient();
        (t.kind === "kit" ? sb.rpc("increment_kit_play", { p_kit: t.id }) : sb.rpc("increment_play", { p_beat: t.id })).then(() => {});
      }
    },
    [],
  );

  const goTo = useCallback(
    (i: number) => {
      const q = state.current.queue;
      if (i < 0 || i >= q.length) return;
      state.current = { ...state.current, index: i };
      setIndex(i);
      start(q[i]);
    },
    [start],
  );

  const next = useCallback(() => {
    const { queue: q, index: i, loop: l } = state.current;
    if (i + 1 < q.length) goTo(i + 1);
    else if (l === "all" && q.length) goTo(0);
  }, [goTo]);

  const prev = useCallback(() => {
    const audio = getAudio();
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const { index: i } = state.current;
    if (i > 0) goTo(i - 1);
  }, [goTo]);

  useEffect(() => {
    const a = getAudio();
    if (!a) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => setTime(a.currentTime);
    const onMeta = () => setDuration(a.duration);
    const onEnded = () => {
      if (state.current.loop === "one") {
        a.currentTime = 0;
        a.play().catch(() => {});
      } else next();
    };
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("ended", onEnded);
    return () => {
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("ended", onEnded);
    };
  }, [next]);

  useEffect(() => {
    const a = getAudio();
    if (a) a.volume = volume;
  }, [volume]);

  const toggle = useCallback(
    (t: Track) => {
      const audio = getAudio();
      if (!audio) return;
      const { queue: q, index: i } = state.current;
      if (q[i]?.id === t.id) {
        if (audio.paused) audio.play().catch(() => {});
        else audio.pause();
        return;
      }
      const at = q.findIndex((x) => x.id === t.id);
      if (at >= 0) return goTo(at);
      const nq = [...q.slice(0, i + 1), t, ...q.slice(i + 1)];
      setQueue(nq);
      state.current = { ...state.current, queue: nq };
      goTo(i + 1);
    },
    [goTo],
  );

  const playList = useCallback(
    (list: Track[], i: number) => {
      const audio = getAudio();
      const { queue: q, index: ci } = state.current;
      if (q[ci]?.id === list[i]?.id && audio) {
        if (audio.paused) audio.play().catch(() => {});
        else audio.pause();
        return;
      }
      setQueue(list);
      state.current = { ...state.current, queue: list };
      goTo(i);
    },
    [goTo],
  );

  const addToQueue = useCallback((t: Track) => {
    setQueue((q) => (q.some((x) => x.id === t.id) ? q : [...q, t]));
  }, []);

  return (
    <PlayerContext.Provider value={{ current, playing, queue, toggle, playList, addToQueue, next, prev, getAudio }}>
      {children}
      {current && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel/95 backdrop-blur">
          <div
            className="group h-1.5 cursor-pointer bg-line"
            onClick={(e) => {
              const audio = getAudio();
              if (!audio?.duration) return;
              const r = e.currentTarget.getBoundingClientRect();
              audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
            }}
          >
            <div className="h-full bg-saffron" style={{ width: `${duration ? (time / duration) * 100 : 0}%` }} />
          </div>
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
            {/* Track */}
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {current.artwork ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={current.artwork} alt="" className="h-11 w-11 shrink-0 rounded-md object-cover" />
              ) : (
                <div className="ajrak h-11 w-11 shrink-0 rounded-md bg-panel-2" />
              )}
              <div className="min-w-0">
                <Link href={hrefOf(current)} className="block truncate text-sm font-semibold hover:text-saffron">{current.title}</Link>
                <div className="truncate text-xs text-muted">{current.producer}</div>
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-1 sm:gap-2">
              <IconBtn label="Previous" onClick={prev}>
                <path d="M6 5h2v14H6zM20 5v14L9 12z" />
              </IconBtn>
              <PlayButton playing={playing} onClick={() => toggle(current)} />
              <IconBtn label="Next" onClick={next} disabled={index + 1 >= queue.length && loop !== "all"}>
                <path d="M16 5h2v14h-2zM4 5v14l11-7z" />
              </IconBtn>
              <button
                type="button"
                aria-label={`Loop: ${loop}`}
                title={loop === "off" ? "Loop off" : loop === "all" ? "Loop queue" : "Loop this track"}
                onClick={() => setLoop((l) => (l === "off" ? "all" : l === "all" ? "one" : "off"))}
                className={`relative hidden h-9 w-9 place-items-center rounded-full sm:grid ${loop === "off" ? "text-muted hover:text-sand" : "text-saffron"}`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></svg>
                {loop === "one" && <span className="absolute top-1 right-1 text-[9px] font-bold">1</span>}
              </button>
            </div>

            {/* Right side */}
            <div className="hidden flex-1 items-center justify-end gap-3 md:flex">
              <span className="font-mono text-xs text-muted tabular-nums">{fmt(time)} / {fmt(duration)}</span>
              <input
                type="range" min={0} max={1} step={0.01} value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Volume" className="w-24 accent-saffron"
              />
              <button type="button" onClick={() => setShowQueue((s) => !s)} className={`btn-ghost px-3 py-1 text-xs ${showQueue ? "border-saffron text-saffron" : ""}`}>
                Queue {queue.length > 1 && `(${queue.length})`}
              </button>
              <Link href={hrefOf(current)} className="btn-primary px-3 py-1 text-xs">{current.kind === "sample" ? "Browse" : "Buy"}</Link>
            </div>
          </div>

          {showQueue && (
            <div className="absolute right-4 bottom-full mb-2 max-h-96 w-80 overflow-y-auto rounded-2xl border border-line bg-panel p-2 shadow-2xl shadow-black/60">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-xs font-semibold tracking-wide text-muted uppercase">Up next</span>
                {queue.length > 1 && (
                  <button className="text-xs text-muted hover:text-henna" onClick={() => { setQueue(current ? [current] : []); setIndex(0); }}>Clear</button>
                )}
              </div>
              {queue.map((t, i) => (
                <button
                  key={t.id}
                  onClick={() => goTo(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-panel-2 ${i === index ? "text-saffron" : ""}`}
                >
                  <span className="w-5 text-xs text-muted">{i === index ? "▶" : i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{t.title}<span className="text-muted"> · {t.producer}</span></span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </PlayerContext.Provider>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled}
      className="grid h-9 w-9 place-items-center rounded-full text-sand hover:text-saffron disabled:opacity-30">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">{children}</svg>
    </button>
  );
}

export function PlayButton({ playing, onClick, size = "md" }: { playing: boolean; onClick: () => void; size?: "sm" | "md" | "lg" }) {
  const s = size === "lg" ? "h-14 w-14" : size === "sm" ? "h-8 w-8" : "h-10 w-10";
  return (
    <button
      type="button"
      aria-label={playing ? "Pause" : "Play"}
      onClick={onClick}
      className={`${s} grid shrink-0 place-items-center rounded-full bg-saffron text-ink transition hover:scale-105`}
    >
      {playing ? (
        <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="ml-0.5 h-1/2 w-1/2" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" /></svg>
      )}
    </button>
  );
}

export function TrackPlayButton({ track, size, list }: { track: Track; size?: "sm" | "md" | "lg"; list?: Track[] }) {
  const { current, playing, toggle, playList } = usePlayer();
  const active = current?.id === track.id && playing;
  return (
    <PlayButton
      size={size}
      playing={active}
      onClick={() => {
        if (list && list.length) {
          const i = list.findIndex((x) => x.id === track.id);
          playList(list, Math.max(i, 0));
        } else toggle(track);
      }}
    />
  );
}
