import Link from "next/link";
import { ActionForm } from "@/components/forms";
import { featureBeat, reviewBeat, runFileSweep, runFingerprintSweep } from "@/app/actions/admin";
import type { FileCheck } from "@/components/file-status";
import { requireAdmin } from "@/lib/auth";
import { genreLabel, MASTER_FILENAMES } from "@/lib/constants";
import { date, pkr, publicUrl } from "@/lib/utils";

export const maxDuration = 300;

export const metadata = { title: "Uploads · Admin" };

export default async function AdminBeats({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { supabase } = await requireAdmin();
  if (tab === "live") return <LiveBeats supabase={supabase} />;
  const { data: beats } = await supabase
    .from("beats")
    .select("*, producer:producer_profiles!beats_producer_id_fkey(stage_name, slug), beat_licences(licence_type, price_pkr, enabled)")
    .in("status", ["approved", "rejected", "removed"])
    .order("created_at", { ascending: false })
    .limit(40);

  // Signed links so the reviewer can check the untagged masters.
  const signed = new Map<string, string>();
  const paths = (beats ?? []).flatMap((b) =>
    (["mp3", "wav", "stems"] as const).filter((k) => b[`has_${k}`]).map((k) => `${b.producer_id}/${b.id}/${MASTER_FILENAMES[k]}`));
  if (paths.length) {
    const { data } = await supabase.storage.from("masters").createSignedUrls(paths, 3600);
    data?.forEach((d) => d.path && d.signedUrl && signed.set(d.path, d.signedUrl));
  }

  return (
    <div className="space-y-4">
      <Tabs active="pending" />
      <p className="text-sm text-muted">
        Uploads go live instantly. Spot-check new ones here: voice tag on the preview, correct tags, no recognisable
        commercial samples, AI use declared. Take down anything that breaks the rules — the producer sees your note.
      </p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <ActionForm action={runFingerprintSweep}><button className="btn-ghost">Run audio check on unchecked uploads</button></ActionForm>
        <ActionForm action={runFileSweep}><button className="btn-ghost">Check buyer files on unchecked uploads</button></ActionForm>
        <span className="text-muted">Both normally run automatically after each upload.</span>
      </div>
      {!beats?.length && <p className="rounded-3xl border border-dashed border-white/10 bg-white/[0.015] p-10 text-center text-muted">No uploads yet.</p>}
      {beats?.map((b) => (
        <div key={b.id} className={`card space-y-3 p-5 ${b.status === "rejected" || b.status === "removed" ? "border-henna/30 opacity-70" : ""}`}>
          <div className="flex flex-wrap items-baseline gap-3">
            <Link href={`/beats/${b.id}`} className="text-lg font-semibold hover:text-saffron">{b.title}</Link>
            <span className="text-sm text-muted">by {b.producer?.stage_name} · {genreLabel(b.genre)} · {b.bpm ?? "?"} BPM · uploaded {date(b.created_at)}</span>
            {(b.status === "rejected" || b.status === "removed") && <span className="badge border-henna/60 bg-henna/10 font-semibold text-henna">Taken down — hidden from the site</span>}
            {b.fp_checked_at
              ? b.fp_match_beat
                ? <Link href={`/beats/${b.fp_match_beat}`} className="badge border-henna/60 text-henna">audio {Math.round((b.fp_score ?? 0) * 100)}% like another beat ↗</Link>
                : <span className="badge border-teal/50 text-teal">audio check ✓</span>
              : <span className="badge">audio not checked yet</span>}
            {b.ai_generated
              ? <span className="badge border-teal/50 text-teal">AI: {b.ai_tool || "unspecified"}</span>
              : <span className="badge border-white/15 text-muted">Declared: no AI</span>}
            {b.beat_licences?.some((l: { licence_type: string; enabled: boolean }) => l.licence_type === "exclusive" && l.enabled) && (
              b.exclusive_free_confirmed_at
                ? <span className="badge border-white/15 text-muted" title={`Confirmed ${new Date(b.exclusive_free_confirmed_at).toLocaleString("en-PK")}`}>Exclusive: not sold elsewhere ✓</span>
                : <span className="badge border-saffron/50 text-saffron">Exclusive: not confirmed (old upload)</span>
            )}
          </div>
          {(b.has_mp3 || b.has_wav || b.has_stems) && (
            <div className="flex flex-wrap items-start gap-2 text-xs">
              <span className="pt-0.5 text-muted">Buyer files:</span>
              {!b.files_checked_at && <span className="badge">not checked yet</span>}
              {b.file_checks && Object.entries(b.file_checks as Record<string, FileCheck>).map(([k, c]) => (
                <span key={k} title={[...c.issues, ...c.warnings].join("\n") || "No problems"}
                  className={`badge ${!c.ok ? "border-henna/60 text-henna" : c.warnings.length ? "border-saffron/50 text-saffron" : "border-teal/50 text-teal"}`}>
                  {k.toUpperCase()} {!c.ok ? `✗ ${c.issues[0]}` : c.warnings.length ? `! ${c.warnings[0]}` : "✓"}
                </span>
              ))}
            </div>
          )}
          {publicUrl(b.preview_path) && <audio controls preload="none" src={publicUrl(b.preview_path)!} className="w-full" />}
          <div className="flex flex-wrap gap-3 text-sm">
            {(["mp3", "wav", "stems"] as const).map((k) => {
              const url = signed.get(`${b.producer_id}/${b.id}/${MASTER_FILENAMES[k]}`);
              return url ? <a key={k} href={url} className="link">{k.toUpperCase()} master</a> : <span key={k} className="text-muted">no {k}</span>;
            })}
            <span className="text-muted">|</span>
            {b.beat_licences.filter((l: { enabled: boolean }) => l.enabled).map((l: { licence_type: string; price_pkr: number }) => (
              <span key={l.licence_type} className="badge">{l.licence_type}: {pkr(l.price_pkr)}</span>
            ))}
          </div>
          {b.tags.length > 0 && <p className="text-xs text-muted">Tags: {b.tags.join(", ")}</p>}
          <ActionForm action={reviewBeat} className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-3">
            <input type="hidden" name="beat_id" value={b.id} />
            {b.status === "rejected" || b.status === "removed" ? (
              <>
                {b.review_note && <span className="text-sm text-muted">Reason: {b.review_note}</span>}
                <button name="decision" value="approve" className="btn-ghost">Restore</button>
              </>
            ) : (
              <>
                <input name="note" placeholder="Reason (shown to the producer)" className="input max-w-md" />
                <button name="decision" value="reject" className="btn-danger">Take down</button>
                <button name="decision" value="strike" className="btn-danger">Take down + strike</button>
              </>
            )}
          </ActionForm>
        </div>
      ))}
    </div>
  );
}

function Tabs({ active }: { active: "pending" | "live" }) {
  return (
    <div className="flex gap-2 text-sm">
      <Link href="/admin/beats" className={active === "pending" ? "btn-primary" : "btn-ghost"}>Recent uploads</Link>
      <Link href="/admin/beats?tab=live" className={active === "live" ? "btn-primary" : "btn-ghost"}>Live beats & featuring</Link>
    </div>
  );
}

async function LiveBeats({ supabase }: { supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"] }) {
  const { data: beats } = await supabase
    .from("beats")
    .select("id, title, plays, featured_until, published_at, producer:producer_profiles!beats_producer_id_fkey(stage_name)")
    .eq("status", "approved")
    .order("featured_until", { ascending: false, nullsFirst: false })
    .order("plays", { ascending: false })
    .limit(200);
  const now = new Date();
  return (
    <div className="space-y-4">
      <Tabs active="live" />
      <p className="text-sm text-muted">Featured beats show at the top of the home page with a FEATURED tag. Use it for paid boosts or staff picks.</p>
      <div className="card overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Beat</th><th>Producer</th><th>Plays</th><th>Featured</th><th></th></tr></thead>
          <tbody>
            {beats?.map((b) => {
              const on = b.featured_until && new Date(b.featured_until) > now;
              return (
                <tr key={b.id}>
                  <td><Link href={`/beats/${b.id}`} className="link">{b.title}</Link></td>
                  <td>{(b.producer as unknown as { stage_name: string } | null)?.stage_name}</td>
                  <td>{b.plays}</td>
                  <td>{on ? <span className="text-saffron">until {date(b.featured_until)}</span> : <span className="text-muted">—</span>}</td>
                  <td>
                    <ActionForm action={featureBeat} className="flex gap-1">
                      <input type="hidden" name="beat_id" value={b.id} />
                      <button name="days" value="7" className="btn-ghost px-2 py-1 text-xs">7 days</button>
                      <button name="days" value="30" className="btn-ghost px-2 py-1 text-xs">30 days</button>
                      {on && <button name="days" value="0" className="btn-danger px-2 py-1 text-xs">Stop</button>}
                    </ActionForm>
                  </td>
                </tr>
              );
            })}
            {!beats?.length && <tr><td colSpan={5} className="text-center text-muted">No live beats yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
