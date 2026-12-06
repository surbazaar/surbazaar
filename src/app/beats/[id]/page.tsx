import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Artwork, BEAT_SELECT, type BeatRow } from "@/components/beat-card";
import { FollowButton, LikeButton } from "@/components/social";
import { TrackList } from "@/components/track-list";
import { messageUser } from "@/app/actions/social";
import { ActionForm, Submit } from "@/components/forms";
import { Waveform } from "@/components/waveform";
import { addToCart, claimFree, reportBeat } from "@/app/actions/shop";
import { getSession } from "@/lib/auth";
import { LICENCE_ORDER, LICENCES, REPORT_REASONS, genreLabel, type LicenceType } from "@/lib/constants";
import { date, pkr, publicUrl } from "@/lib/utils";
import { ArtHero, Eyebrow, SectionTitle } from "@/components/page-header";

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { supabase, user, profile } = await getSession();
  const { data: beat } = await supabase
    .from("beats")
    .select("*, producer:producer_profiles!beats_producer_id_fkey(user_id, stage_name, slug, city, founding), beat_licences(licence_type, price_pkr, enabled)")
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
  const [{ count: likeCount }, myLike, myFollow, { count: followers }, { data: more }] = await Promise.all([
    supabase.from("likes").select("*", { count: "exact", head: true }).eq("beat_id", beat.id),
    user ? supabase.from("likes").select("beat_id").eq("user_id", user.id).eq("beat_id", beat.id).maybeSingle() : Promise.resolve({ data: null }),
    user ? supabase.from("follows").select("producer_id").eq("follower_id", user.id).eq("producer_id", beat.producer_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("producer_id", beat.producer_id),
    supabase.from("beats").select(BEAT_SELECT).eq("producer_id", beat.producer_id).eq("status", "approved").neq("id", beat.id).order("plays", { ascending: false }).limit(5),
  ]);
  const licences = (beat.beat_licences as { licence_type: LicenceType; price_pkr: number; enabled: boolean }[])
    .filter((l) => l.enabled)
    .sort((a, b) => LICENCE_ORDER.indexOf(a.licence_type) - LICENCE_ORDER.indexOf(b.licence_type));
  const paid = licences.filter((l) => l.licence_type !== "free");
  const free = licences.find((l) => l.licence_type === "free");
  const src = publicUrl(beat.preview_path);
  const isOwner = user?.id === beat.producer_id;
  const live = beat.status === "approved";

  return (
    <div className="space-y-10">
      {!live && (
        <div className="card border-saffron/40 p-4 text-sm text-saffron">
          {beat.status === "sold_exclusive"
            ? "This beat was sold exclusively and is no longer for sale. Existing licences stay valid."
            : `Status: ${beat.status}. Only you${profile?.role === "admin" ? " (admin)" : ""} can see this page.`}
        </div>
      )}

      <ArtHero image={publicUrl(beat.artwork_path)}>
      <div className="grid items-end gap-8 md:grid-cols-[300px_1fr]">
        <div className="animate-rise">
          <Artwork path={beat.artwork_path} title={beat.title} className="rounded-3xl shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)] ring-1 ring-white/10" />
        </div>
        <div className="min-w-0 space-y-5 animate-rise [animation-delay:100ms]">
          <div>
            <Eyebrow>{genreLabel(beat.genre)}{beat.bpm != null ? ` · ${beat.bpm} BPM` : ""}{beat.musical_key ? ` · ${beat.musical_key}` : ""}</Eyebrow>
            <h1 className="h-display mt-3 text-4xl leading-[1.05] break-words sm:text-5xl lg:text-6xl">{beat.title}</h1>
            <p className="mt-3 text-lg text-muted">
              by{" "}
              <Link href={`/p/${beat.producer.slug}`} className="link">{beat.producer.stage_name}</Link>
              {beat.producer.city && ` · ${beat.producer.city}`}
              {beat.producer.founding && <span className="badge ml-2 border-saffron/50 text-saffron">Founding producer</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <LikeButton beatId={beat.id} userId={user?.id ?? null} liked={!!myLike.data} count={likeCount ?? 0} />
              <FollowButton producerId={beat.producer_id} userId={user?.id ?? null} following={!!myFollow.data} followers={followers ?? 0} />
              {user && !isOwner && (
                <form action={messageUser}>
                  <input type="hidden" name="user_id" value={beat.producer_id} />
                  <button className="btn-ghost">Message</button>
                </form>
              )}
              <span className="badge"><svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>{beat.plays} plays</span>
            </div>
          </div>
          <div className="rounded-3xl border border-white/10 bg-ink/50 p-4 backdrop-blur">
          {src ? (
            <Waveform track={{ id: beat.id, title: beat.title, producer: beat.producer.stage_name, src }} />
          ) : (
            <p className="text-sm text-muted">No preview uploaded.</p>
          )}
          </div>
          <div className="flex flex-wrap gap-2">
            {beat.moods.map((m: string) => <span key={m} className="badge">{m}</span>)}
            {beat.instruments.map((m: string) => <span key={m} className="badge">{m}</span>)}
            {beat.ai_generated && (
              <span className="badge border-teal/50 text-teal">AI-assisted{beat.ai_tool ? ` (${beat.ai_tool})` : ""}</span>
            )}
          </div>
          {beat.description && <p className="max-w-2xl whitespace-pre-line text-sm text-muted">{beat.description}</p>}
          {beat.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs">{beat.tags.map((t: string) => <Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="text-muted hover:text-saffron">#{t}</Link>)}</div>
          )}
        </div>
      </div>
      </ArtHero>

      {live && !isOwner && (
        <section id="licences" className="grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_340px]">
          <div>
            <SectionTitle>Choose a licence</SectionTitle>
            {paid.length ? (
              <ActionForm action={addToCart} className="space-y-3">
                <input type="hidden" name="beat_id" value={beat.id} />
                {paid.map((l, i) => {
                  const info = LICENCES[l.licence_type];
                  return (
                    <label key={l.licence_type} className="card group relative flex cursor-pointer items-start gap-4 overflow-hidden rounded-2xl p-5 transition hover:border-white/20 has-[:checked]:border-saffron has-[:checked]:bg-saffron/[0.06] has-[:checked]:shadow-[0_0_0_1px_rgb(255_139_26/0.5),0_20px_50px_-25px_rgb(255_139_26/0.5)]">
                      <input type="radio" name="licence" value={l.licence_type} defaultChecked={i === 0} className="mt-1 accent-saffron" />
                      <div className="flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-base font-bold">{info.name}{l.licence_type === "exclusive" && <span className="badge ml-2 border-henna/50 text-henna">One buyer only</span>}</span>
                          <span className="h-display text-xl text-saffron">{pkr(l.price_pkr)}</span>
                        </div>
                        <div className="mt-1 text-xs text-muted">{info.files} · {info.summary}</div>
                      </div>
                    </label>
                  );
                })}
                <div className="flex items-center gap-4 pt-2">
                  <Submit className="btn-primary px-8 py-3 text-base">Add to cart</Submit>
                  <Link href="/licences" className="text-sm text-muted hover:text-sand">Compare licence terms</Link>
                </div>
              </ActionForm>
            ) : (
              <p className="mt-3 text-sm text-muted">This beat is only offered under the free licence.</p>
            )}
          </div>

          {free && (
            <div id="free" className="card h-fit scroll-mt-24 p-6 lg:mt-12">
              <span className="badge border-teal/50 text-teal">Free</span>
              <h3 className="h-display mt-3 text-lg">Free for non-profit use</h3>
              <p className="mt-1 text-xs text-muted">{LICENCES.free.summary} You get the tagged MP3 and a licence PDF.</p>
              {user ? (
                <ActionForm action={claimFree} className="mt-4 space-y-3">
                  <input type="hidden" name="beat_id" value={beat.id} />
                  <input name="buyer_name" required placeholder="Licensee name (you or your artist name)" defaultValue={profile?.display_name} className="input" />
                  <label className="flex items-start gap-2 text-xs text-muted">
                    <input type="checkbox" name="agree" required className="mt-0.5 accent-saffron" />
                    I won&apos;t monetise this and will credit the producer.
                  </label>
                  <Submit className="btn-ghost w-full">Get free licence</Submit>
                </ActionForm>
              ) : (
                <Link href={`/login?next=/beats/${beat.id}`} className="btn-ghost mt-4 w-full">Sign in to download free</Link>
              )}
            </div>
          )}
        </section>
      )}

      {isOwner && (
        <div className="card p-4 text-sm">
          This is your beat. <Link href={`/studio/beats/${beat.id}`} className="link">Edit it in your studio</Link>.
        </div>
      )}

      {more && more.length > 0 && (
        <section>
          <SectionTitle action={<Link href={`/p/${beat.producer.slug}`} className="text-sm text-muted hover:text-saffron">See all →</Link>}>More from {beat.producer.stage_name}</SectionTitle>
          <TrackList beats={more as unknown as BeatRow[]} userId={user?.id ?? null} numbered={false} />
        </section>
      )}

      <section className="grid gap-6 border-t border-white/[0.07] pt-8 text-sm text-muted md:grid-cols-2">
        <div>
          <h3 className="font-semibold text-sand">Proof of upload</h3>
          <p className="mt-1">
            Uploaded {date(beat.created_at)}
            {beat.file_hash && <> · fingerprint <code className="font-mono text-xs">{beat.file_hash.slice(0, 16)}…</code></>}
          </p>
          <p className="mt-1">The producer has confirmed this is original work with all samples cleared.</p>
        </div>
        <details className="group">
          <summary className="cursor-pointer font-semibold text-sand">Report this beat</summary>
          <ActionForm action={reportBeat} className="mt-3 space-y-3">
            <input type="hidden" name="beat_id" value={beat.id} />
            <select name="reason" required className="input">
              {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <textarea name="details" rows={3} placeholder="Details, links to the original…" className="input" />
            {!user && <input name="email" type="email" required placeholder="Your email" className="input" />}
            <Submit className="btn-danger">Send report</Submit>
          </ActionForm>
        </details>
      </section>
    </div>
  );
}
