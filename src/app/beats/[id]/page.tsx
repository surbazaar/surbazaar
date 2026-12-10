import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { Artwork, BEAT_SELECT, BeatTile, beatTrack, type BeatRow } from "@/components/beat-card";
import { FollowButton, LikeButton } from "@/components/social";
import { ActionForm, Submit } from "@/components/forms";
import { Waveform } from "@/components/waveform";
import { claimFree, reportBeat } from "@/app/actions/shop";
import { getSession } from "@/lib/auth";
import { LICENCE_FILES, LICENCE_ORDER, LICENCES, REPORT_REASONS, genreLabel, type LicenceType } from "@/lib/constants";
import { date, publicUrl } from "@/lib/utils";
import { SectionTitle } from "@/components/page-header";
import { Rail } from "@/components/discover";
import { LicencePicker, type Offer } from "@/components/licence-picker";
import type { ProducerTerms } from "@/lib/licence-terms";
import { QueueShare } from "@/components/beat-actions";
import { TrackPlayButton, type Track } from "@/components/player";

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { supabase, user, profile } = await getSession();
  const { data: beat } = await supabase
    .from("beats")
    .select("*, producer:producer_profiles!beats_producer_id_fkey(user_id, stage_name, slug, city, founding, verified, avatar_path), beat_licences(licence_type, price_pkr, enabled)")
    .eq("id", id)
    .maybeSingle();
  return beat ? { beat, user, profile } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load((await params).id);
  return { title: r ? `${r.beat.title} by ${r.beat.producer?.stage_name}` : "Beat not found" };
}

export default async function BeatPage({ params }: Props) {
  const r = await load((await params).id);
  if (!r) notFound();
  const { beat, user, profile } = r;
  const { supabase } = await getSession();
  const [{ count: likeCount }, myLike, myFollow, { count: followers }, { data: more }, { data: related }, { data: licenceTerms }] = await Promise.all([
    supabase.from("likes").select("*", { count: "exact", head: true }).eq("beat_id", beat.id),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id).eq("beat_id", beat.id).maybeSingle() : Promise.resolve({ data: null }),
    user ? supabase.from("follows").select("producer_id").eq("follower_id", user.id).eq("producer_id", beat.producer_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("producer_id", beat.producer_id),
    supabase.from("beats").select(BEAT_SELECT).eq("producer_id", beat.producer_id).eq("status", "approved").neq("id", beat.id).order("plays", { ascending: false }).limit(10),
    supabase.from("beats").select(BEAT_SELECT).eq("genre", beat.genre).eq("status", "approved").neq("id", beat.id).neq("producer_id", beat.producer_id).order("plays", { ascending: false }).limit(10),
    supabase.rpc("producer_licence_terms", { p_producer: beat.producer_id }),
  ]);
  // A licence is paused while a file it delivers failed the automatic check.
  const problems = (beat.file_problems ?? []) as string[];
  const paused = (t: LicenceType) => (LICENCE_FILES[t] as string[]).some((f) => problems.includes(f));
  const licences = (beat.beat_licences as { licence_type: LicenceType; price_pkr: number; enabled: boolean }[])
    .filter((l) => l.enabled && !paused(l.licence_type))
    .sort((a, b) => LICENCE_ORDER.indexOf(a.licence_type) - LICENCE_ORDER.indexOf(b.licence_type));
  const offers: Offer[] = licences.filter((l) => l.licence_type !== "free").map((l) => ({ type: l.licence_type, price: l.price_pkr }));
  const free = licences.find((l) => l.licence_type === "free");
  const src = publicUrl(beat.preview_path);
  const track: Track | null = src ? { id: beat.id, title: beat.title, producer: beat.producer.stage_name, src, artwork: publicUrl(beat.artwork_path), kind: "beat" } : null;
  const isOwner = user?.id === beat.producer_id;
  const pausedForOwner = isOwner ? (beat.beat_licences as { licence_type: LicenceType; enabled: boolean }[]).filter((l) => l.enabled && paused(l.licence_type)) : [];
  const live = beat.status === "approved";
  const moreRows = (more ?? []) as unknown as BeatRow[];
  const relatedRows = (related ?? []) as unknown as BeatRow[];
  const moreList = moreRows.map(beatTrack).filter(Boolean) as Track[];
  const relatedList = relatedRows.map(beatTrack).filter(Boolean) as Track[];
  const info: [string, React.ReactNode][] = [
    ["Published", date(beat.published_at ?? beat.created_at)],
    ["Genre", <Link key="g" href={`/beats?genre=${beat.genre}`} className="hover:text-saffron">{genreLabel(beat.genre)}</Link>],
    ["BPM", beat.bpm ?? "—"],
    ["Key", beat.musical_key ?? "—"],
    ["Plays", Number(beat.plays).toLocaleString()],
  ];

  return (
    <div className="relative space-y-8">
      {/* soft artwork glow behind the top of the page */}
      <div className="pointer-events-none absolute -inset-x-4 -top-8 h-[420px] overflow-hidden" aria-hidden>
        {publicUrl(beat.artwork_path)
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={publicUrl(beat.artwork_path)!} alt="" className="h-full w-full scale-125 object-cover opacity-25 blur-3xl" />
          : <div className="glow h-full w-full opacity-60" />}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-ink" />
      </div>

      {!live && (
        <div className="card relative border-saffron/40 p-4 text-sm text-saffron">
          {beat.status === "sold_exclusive"
            ? "This beat was sold exclusively and is no longer for sale. Existing licences stay valid."
            : `Status: ${beat.status}. Only you${profile?.role === "admin" ? " (admin)" : ""} can see this page.`}
        </div>
      )}

      <div className="relative grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* ---------- Left: track card ---------- */}
        <aside className="card p-6 lg:sticky lg:top-24">
          <div className="relative mx-auto max-w-[260px]">
            <Artwork path={beat.artwork_path} title={beat.title} className="rounded-xl shadow-[0_25px_60px_-20px_rgb(0_0_0/0.9)]" />
            {track && <div className="absolute right-3 bottom-3"><TrackPlayButton track={track} size="lg" /></div>}
          </div>
          <h1 className="mt-5 text-center text-2xl leading-tight font-extrabold break-words">{beat.title}</h1>
          <Link href={`/p/${beat.producer.slug}`} className="mt-1 flex items-center justify-center gap-1.5 text-sm text-muted hover:text-sand">
            {beat.producer.stage_name}
            {beat.producer.verified && <span className="text-saffron" title="Verified">✓</span>}
          </Link>
          {beat.producer.founding && <div className="mt-2 text-center"><span className="badge border-saffron/50 text-saffron">Founding producer</span></div>}

          <div className="relative mt-5 flex items-start justify-center gap-4">
            <div className="flex flex-col items-center gap-1">
              <LikeButton beatId={beat.id} userId={user?.id ?? null} liked={!!myLike.data} count={likeCount ?? 0} />
            </div>
            <QueueShare track={track} url={`https://${(await headers()).get("host") ?? "surbazaar.pk"}/beats/${beat.id}`} />
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <FollowButton producerId={beat.producer_id} userId={user?.id ?? null} following={!!myFollow.data} followers={followers ?? 0} small />
          </div>

          <div className="mt-6 border-t border-white/[0.07] pt-5">
            <h3 className="label">Information</h3>
            <dl className="mt-3 space-y-2.5 text-sm">
              {info.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>
              ))}
            </dl>
          </div>

          {(beat.moods.length > 0 || beat.instruments.length > 0 || beat.tags.length > 0) && (
            <div className="mt-6 border-t border-white/[0.07] pt-5">
              <h3 className="label">Tags</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {beat.tags.map((t: string) => <Link key={`t${t}`} href={`/feed?c=new&tag=${encodeURIComponent(t)}`} className="rounded-full bg-white/[0.07] px-3 py-1 text-xs font-bold hover:bg-white/[0.14]">#{t}</Link>)}
                {beat.moods.map((m: string) => <Link key={`m${m}`} href={`/feed?c=new&mood=${encodeURIComponent(m)}`} className="rounded-full bg-white/[0.07] px-3 py-1 text-xs font-bold hover:bg-white/[0.14]">{m}</Link>)}
                {beat.instruments.map((m: string) => <Link key={`i${m}`} href={`/feed?c=new&inst=${encodeURIComponent(m)}`} className="rounded-full bg-white/[0.07] px-3 py-1 text-xs font-bold hover:bg-white/[0.14]">{m}</Link>)}
              </div>
              {beat.ai_generated && <p className="mt-3 text-xs text-teal">AI-assisted{beat.ai_tool ? ` (${beat.ai_tool})` : ""}</p>}
            </div>
          )}

          <div className="mt-6 border-t border-white/[0.07] pt-5 text-xs text-muted">
            <p>Uploaded {date(beat.created_at)}{beat.file_hash && <> · fingerprint <code className="font-mono">{beat.file_hash.slice(0, 12)}…</code></>}</p>
            <p className="mt-1">The producer confirmed this is original work with all samples cleared.</p>
            <details className="mt-4">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-saffron hover:underline">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M5 21V4h11l-1.5 4L16 12H7v9z" /></svg>
                Report Track
              </summary>
              <ActionForm action={reportBeat} className="mt-3 space-y-3">
                <input type="hidden" name="beat_id" value={beat.id} />
                <select name="reason" required className="input">
                  {REPORT_REASONS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                </select>
                <textarea name="details" rows={3} placeholder="Details, links to the original…" className="input" />
                {!user && <input name="email" type="email" required placeholder="Your email" className="input" />}
                <Submit className="btn-danger">Send report</Submit>
              </ActionForm>
            </details>
          </div>
        </aside>

        {/* ---------- Right: preview, description, licensing, rails ---------- */}
        <div className="min-w-0 space-y-8">
          {track && (
            <div className="card p-5">
              <Waveform track={{ id: beat.id, title: beat.title, producer: beat.producer.stage_name, src: track.src }} />
            </div>
          )}

          {(beat.description || isOwner) && (
            <section className="card p-6">
              <h2 className="text-xl font-bold">Description</h2>
              {beat.description ? (
                <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-line text-sand/90">{beat.description}</p>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  No description yet. <Link href={`/studio/beats/${beat.id}`} className="link">Add one</Link> — tell buyers the vibe, what it&apos;s good for and any credits.
                </p>
              )}
            </section>
          )}

          {pausedForOwner.length > 0 && (
            <div className="card border-henna/50 p-4 text-sm">
              <b className="text-henna">Paused: {pausedForOwner.map((l) => LICENCES[l.licence_type].name).join(", ")}.</b>{" "}
              A file in {pausedForOwner.length > 1 ? "these licences" : "this licence"} failed our check, so buyers can&apos;t see it.{" "}
              <Link href={`/studio/beats/${beat.id}`} className="link">Fix the file →</Link>
            </div>
          )}

          {live && !isOwner && (offers.length > 0 || free) && (
            <LicencePicker beatId={beat.id} title={beat.title} offers={offers} hasFree={!!free} terms={(licenceTerms ?? undefined) as ProducerTerms | undefined} />
          )}

          {live && !isOwner && free && (
            <div id="free" className="card scroll-mt-24 p-6">
              <span className="badge border-teal/50 text-teal">Free</span>
              <h3 className="mt-3 text-lg font-bold">Free for non-profit use</h3>
              <p className="mt-1 text-sm text-muted">{LICENCES.free.summary} You get the tagged MP3 and a licence PDF.</p>
              {user ? (
                <ActionForm action={claimFree} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
                  <input type="hidden" name="beat_id" value={beat.id} />
                  <input name="buyer_name" required placeholder="Licensee name (you or your artist name)" defaultValue={profile?.display_name} className="input" />
                  <Submit className="btn-ghost">Get free licence</Submit>
                  <label className="flex items-start gap-2 text-xs text-muted sm:col-span-2">
                    <input type="checkbox" name="agree" required className="mt-0.5 accent-saffron" />
                    I won&apos;t monetise this and will credit the producer.
                  </label>
                </ActionForm>
              ) : (
                <Link href={`/login?next=/beats/${beat.id}`} className="btn-ghost mt-4">Sign in to download free</Link>
              )}
            </div>
          )}

          {isOwner && (
            <div className="card p-4 text-sm">
              This is your beat. <Link href={`/studio/beats/${beat.id}`} className="link">Edit it in your studio</Link>.
            </div>
          )}

          {relatedRows.length > 0 && (
            <section>
              <SectionTitle>Related Tracks</SectionTitle>
              <Rail>
                {relatedRows.map((b) => <div key={b.id} className="w-48 shrink-0 sm:w-56"><BeatTile beat={b} list={relatedList} /></div>)}
              </Rail>
            </section>
          )}

          {moreRows.length > 0 && (
            <section>
              <SectionTitle action={<Link href={`/p/${beat.producer.slug}`} className="text-sm text-muted hover:text-saffron">See all tracks →</Link>}>More from {beat.producer.stage_name}</SectionTitle>
              <Rail>
                {moreRows.map((b) => <div key={b.id} className="w-48 shrink-0 sm:w-56"><BeatTile beat={b} list={moreList} /></div>)}
              </Rail>
            </section>
          )}

        </div>
      </div>
    </div>
  );
}
