"use client";

import { useState, useTransition } from "react";
import { finishOnboarding } from "@/app/actions/onboarding";
import { Avatar } from "@/components/avatar";
import { LogoMark } from "@/components/logo";
import { usePlayer, type Track } from "@/components/player";

export type GenreOption = { value: string; label: string; src: string; sampleTitle: string; sampleBy: string; real: boolean; beatId?: string };
export type Creator = { user_id: string; slug: string; stage_name: string; city: string | null; avatar_path: string | null; verified: boolean; plan: string; followers: number; beats: number };
type Intent = "buy" | "sell" | "both";
type Step = "intent" | "genres" | "tags" | "creators";

// Literal class names so Tailwind picks them up.
const TILE: Record<string, { bg: string; badge: string; short: string }> = {
  "desi-hiphop": { bg: "from-orange-500/25", badge: "from-orange-400 to-amber-600", short: "DESI\nHIP-HOP" },
  trap: { bg: "from-red-500/25", badge: "from-red-500 to-orange-500", short: "TRAP" },
  drill: { bg: "from-zinc-400/20", badge: "from-zinc-500 to-zinc-800", short: "DRILL" },
  "boom-bap": { bg: "from-amber-600/25", badge: "from-amber-500 to-yellow-700", short: "BOOM\nBAP" },
  punjabi: { bg: "from-yellow-500/25", badge: "from-yellow-400 to-orange-500", short: "PUNJABI" },
  "sufi-fusion": { bg: "from-emerald-500/25", badge: "from-emerald-400 to-teal-700", short: "SUFI" },
  "qawwali-inspired": { bg: "from-teal-500/25", badge: "from-teal-400 to-cyan-700", short: "QAWWALI" },
  sindhi: { bg: "from-sky-500/25", badge: "from-sky-400 to-blue-700", short: "SINDHI" },
  pashto: { bg: "from-indigo-500/25", badge: "from-indigo-400 to-violet-700", short: "PASHTO" },
  rnb: { bg: "from-fuchsia-500/25", badge: "from-fuchsia-500 to-purple-800", short: "R&B" },
  lofi: { bg: "from-violet-500/25", badge: "from-violet-400 to-indigo-800", short: "LO-FI" },
  pop: { bg: "from-pink-500/25", badge: "from-pink-400 to-rose-600", short: "POP" },
  afrobeat: { bg: "from-lime-500/25", badge: "from-lime-400 to-emerald-700", short: "AFRO\nBEAT" },
  cinematic: { bg: "from-blue-500/25", badge: "from-blue-400 to-indigo-800", short: "CINEMA" },
  other: { bg: "from-neutral-400/20", badge: "from-neutral-400 to-neutral-700", short: "OTHER" },
};

const MIN = 3;

export function Onboarding({ name, next, genres, tags, creators, initial }: {
  name: string; next: string; genres: GenreOption[]; tags: string[]; creators: Creator[];
  initial: { intent: Intent | null; genres: string[]; tags: string[]; follow: string[] };
}) {
  const [step, setStep] = useState<Step>("intent");
  const [intent, setIntent] = useState<Intent | null>(initial.intent);
  const [picked, setPicked] = useState<string[]>(initial.genres);
  const [pickedTags, setPickedTags] = useState<string[]>(initial.tags);
  const [follow, setFollow] = useState<string[]>(initial.follow);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const player = usePlayer();

  const finish = (opts: { intent?: Intent | null; genres?: string[]; tags?: string[]; follow?: string[] } = {}) => {
    setError(null);
    const audio = player.getAudio();
    if (player.current?.kind === "sample" && audio) audio.pause();
    start(async () => {
      const r = await finishOnboarding({
        intent: opts.intent !== undefined ? opts.intent : intent,
        genres: opts.genres ?? picked,
        tags: opts.tags ?? pickedTags,
        follow: opts.follow ?? follow,
        next,
      });
      if (r?.error) setError(r.error);
    });
  };

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const creatorMin = Math.min(MIN, creators.length);
  const order: Step[] = ["intent", "genres", "tags", "creators"];
  const idx = order.indexOf(step);

  return (
    <div className="relative -mx-4 -mt-8 min-h-[85vh] overflow-hidden px-4 py-10 sm:py-14">
      {/* Blurred colour field behind the modal, like a page peeking through */}
      <div className="pointer-events-none absolute inset-0 opacity-60 blur-3xl" aria-hidden>
        <div className="absolute top-10 left-[10%] h-72 w-72 rounded-full bg-saffron/30" />
        <div className="absolute top-40 right-[12%] h-80 w-80 rounded-full bg-fuchsia-600/20" />
        <div className="absolute bottom-0 left-[35%] h-72 w-96 rounded-full bg-teal/15" />
      </div>
      <div className="ajrak pointer-events-none absolute inset-0 opacity-40" />

      <div className="relative mx-auto max-w-5xl">
        {/* progress */}
        {step !== "intent" && (
          <div className="mx-auto mb-5 flex max-w-xs gap-1.5">
            {order.slice(1).map((s, i) => (
              <span key={s} className={`h-1 flex-1 rounded-full transition ${i < idx ? "bg-saffron" : "bg-white/10"}`} />
            ))}
          </div>
        )}

        {step === "intent" && (
          <div className="card mx-auto max-w-xl animate-rise p-7 sm:p-9">
            <LogoMark animated className="h-10 w-10" />
            <h1 className="mt-5 text-2xl font-semibold sm:text-3xl">{name ? `Welcome, ${name}! ` : ""}What do you want to use SurBazaar for?</h1>
            <p className="mt-2 text-sm text-muted">This helps us build a personalised feed for you.</p>
            <div className="mt-7 space-y-3">
              {([
                ["buy", "Browse & buy beats", "bg-saffron/15 text-saffron ring-saffron/30", <path key="a" d="M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0" />],
                ["sell", "Upload & sell beats", "bg-teal/15 text-teal ring-teal/30", <path key="b" d="M12 16V4m0 0-4 4m4-4 4 4M5 20h14" />],
                ["both", "Both browse & upload beats", "bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-400/30", <path key="c" d="M12 3v18M3 12h18" />],
              ] as const).map(([v, label, color, icon]) => (
                <button
                  key={v}
                  onClick={() => {
                    setIntent(v);
                    if (v === "sell") finish({ intent: "sell", genres: [], tags: [], follow: [] });
                    else setStep("genres");
                  }}
                  disabled={pending}
                  className={`group flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition hover:border-saffron/60 hover:bg-white/[0.04] ${intent === v ? "border-saffron/60 bg-white/[0.04]" : "border-white/[0.08] bg-white/[0.02]"}`}
                >
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ring-1 ${color}`}>
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
                  </span>
                  <span className="flex-1 text-base font-semibold">{label}</span>
                  <svg viewBox="0 0 24 24" className="h-5 w-5 text-muted transition group-hover:translate-x-0.5 group-hover:text-saffron" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 6 6 6-6 6" /></svg>
                </button>
              ))}
            </div>
            <div className="mt-6 text-center">
              <button onClick={() => finish({ intent: null, genres: [], tags: [], follow: [] })} disabled={pending} className="text-sm text-muted hover:text-sand">
                {pending ? "Saving…" : "Skip for now"}
              </button>
            </div>
          </div>
        )}

        {step === "genres" && (
          <Panel
            title={`Select ${MIN} or more of your favourite genres`}
            sub="Tap ▶ to hear what each genre sounds like."
            count={picked.length}
            min={MIN}
            onBack={() => setStep("intent")}
            onSkip={() => setStep("tags")}
            onNext={() => setStep("tags")}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {genres.map((g) => <GenreTile key={g.value} g={g} on={picked.includes(g.value)} onToggle={() => toggle(picked, setPicked, g.value)} />)}
            </div>
          </Panel>
        )}

        {step === "tags" && (
          <Panel
            title={`Select ${MIN} or more tags`}
            sub="Sounds, moods and artists you want more of."
            count={pickedTags.length}
            min={MIN}
            onBack={() => setStep("genres")}
            onSkip={() => setStep("creators")}
            onNext={() => setStep("creators")}
          >
            <div className="flex flex-wrap gap-2.5">
              {tags.map((t) => {
                const on = pickedTags.includes(t);
                return (
                  <button key={t} onClick={() => toggle(pickedTags, setPickedTags, t)} aria-pressed={on}
                    className={`rounded-full border px-4 py-2 text-sm font-semibold transition active:scale-95 ${on ? "border-saffron bg-saffron text-ink shadow-[0_6px_20px_-6px_rgb(255_139_26/0.7)]" : "border-white/10 bg-white/[0.05] text-sand hover:border-white/30"}`}>
                    {on && "✓ "}{t}
                  </button>
                );
              })}
            </div>
          </Panel>
        )}

        {step === "creators" && (
          <Panel
            title={`Select ${creatorMin || MIN} or more creators on SurBazaar`}
            sub="Their new drops will show up in your feed."
            count={follow.length}
            min={creatorMin}
            onBack={() => setStep("tags")}
            onSkip={() => finish({ follow: initial.follow })}
            onNext={() => finish()}
            nextLabel="Finish"
            pending={pending}
            extra={creators.length > 0 && (
              <button onClick={() => setFollow(creators.map((c) => c.user_id))} className="rounded-xl bg-white/[0.08] px-4 py-2.5 text-sm font-semibold hover:bg-white/[0.14]">Follow all</button>
            )}
          >
            {creators.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {creators.map((c) => {
                  const on = follow.includes(c.user_id);
                  return (
                    <button key={c.user_id} onClick={() => toggle(follow, setFollow, c.user_id)} aria-pressed={on}
                      className={`relative flex items-center gap-3 rounded-2xl border p-4 text-left transition ${on ? "border-saffron bg-saffron/[0.08]" : "border-white/[0.08] bg-white/[0.02] hover:border-white/25"}`}>
                      <Avatar path={c.avatar_path} name={c.stage_name} className="h-12 w-12 text-lg" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 truncate font-semibold">
                          {c.stage_name}
                          {c.verified && <span className="text-teal" title="Verified">✓</span>}
                          {c.plan === "pro" && <span className="badge border-saffron/50 px-1.5 text-[9px] text-saffron">PRO</span>}
                        </span>
                        <span className="block text-xs text-muted">{c.beats} tracks · {c.followers} followers{c.city ? ` · ${c.city}` : ""}</span>
                      </span>
                      <Check on={on} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="py-10 text-center text-muted">No producers to follow yet — you&apos;ll see them here as they join.</p>
            )}
          </Panel>
        )}

        {error && <p role="alert" className="mt-4 text-center text-sm text-henna">{error}</p>}
      </div>
    </div>
  );
}

function Panel({ title, sub, children, count, min, onBack, onSkip, onNext, nextLabel = "Continue", pending, extra }: {
  title: string; sub: string; children: React.ReactNode; count: number; min: number;
  onBack: () => void; onSkip: () => void; onNext: () => void; nextLabel?: string; pending?: boolean; extra?: React.ReactNode;
}) {
  const ready = count >= min;
  return (
    <div className="card flex max-h-[78vh] animate-rise flex-col overflow-hidden p-0">
      <div className="px-6 pt-7 pb-4 text-center sm:px-8">
        <h1 className="text-xl font-semibold sm:text-2xl">{title}</h1>
        <p className="mt-1 text-sm text-muted">{sub}</p>
      </div>
      <div className="flex-1 overflow-y-auto px-6 pb-6 sm:px-8">{children}</div>
      <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.07] px-6 py-4 sm:px-8">
        <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-sand hover:text-saffron">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5m6-6-6 6 6 6" /></svg>
          Go back
        </button>
        <span className="ml-auto text-xs text-muted">{count} selected</span>
        <button onClick={onSkip} disabled={pending} className="rounded-xl bg-white/[0.08] px-4 py-2.5 text-sm font-semibold hover:bg-white/[0.14]">Skip</button>
        {extra}
        <button onClick={onNext} disabled={!ready || pending} className="btn-primary rounded-xl px-5 py-2.5 disabled:bg-white/[0.06] disabled:text-muted disabled:shadow-none">
          {pending ? "Saving…" : nextLabel} ›
        </button>
      </div>
    </div>
  );
}

function Check({ on }: { on: boolean }) {
  return (
    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${on ? "border-saffron bg-saffron text-ink" : "border-white/30"}`}>
      {on && <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="m5 12 5 5L20 7" /></svg>}
    </span>
  );
}

function GenreTile({ g, on, onToggle }: { g: GenreOption; on: boolean; onToggle: () => void }) {
  const { current, playing, toggle } = usePlayer();
  const style = TILE[g.value] ?? TILE.other;
  // Previews here never count as plays; the player's button links to the beat (or the genre for sample loops).
  const track: Track = { id: `genre-${g.value}`, title: g.sampleTitle, producer: g.sampleBy, src: g.src, kind: "sample", href: g.beatId ? `/beats/${g.beatId}` : `/beats?genre=${g.value}` };
  const active = current?.id === track.id && playing;
  return (
    <div
      role="checkbox"
      aria-checked={on}
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(); } }}
      className={`relative flex cursor-pointer items-center gap-4 overflow-hidden rounded-2xl border bg-gradient-to-r ${style.bg} to-transparent p-4 transition select-none ${on ? "border-saffron shadow-[0_0_0_1px_rgb(255_139_26/0.6)]" : "border-white/[0.08] hover:border-white/25"}`}
    >
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${style.badge} text-center text-[9px] leading-tight font-black whitespace-pre text-white shadow-lg`}>{style.short}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{g.label}</span>
        <span className="flex items-center gap-1.5 truncate text-xs text-muted">
          {active ? (
            <span className="flex h-3 items-end gap-[2px]">{[0.6, 1, 0.4, 0.8].map((h, i) => <span key={i} className="w-[2px] origin-bottom animate-wave rounded-full bg-saffron" style={{ height: `${h * 12}px`, animationDelay: `${i * 0.1}s` }} />)}</span>
          ) : null}
          {g.real ? g.sampleTitle : "Sample loop"}
        </span>
      </span>
      <button
        type="button"
        aria-label={active ? `Pause ${g.label} sample` : `Play ${g.label} sample`}
        onClick={(e) => { e.stopPropagation(); toggle(track); }}
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition hover:scale-105 ${active ? "bg-saffron text-ink" : "bg-white/10 text-sand hover:bg-saffron hover:text-ink"}`}
      >
        {active ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" /></svg>
        )}
      </button>
      <Check on={on} />
    </div>
  );
}
