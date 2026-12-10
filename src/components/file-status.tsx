"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileDrop } from "@/components/file-drop";
import { createClient } from "@/lib/supabase/client";
import { uploadResumable } from "@/lib/upload";

export type FileCheck = { ok: boolean; issues: string[]; warnings: string[]; info: Record<string, string | number | boolean | null> };
type Slot = { key: string; label: string; path: string; ext: string; mime: string; kind: "audio" | "zip"; has: boolean; hint: string };

const LABELS: Record<string, string> = {
  mp3: "Untagged MP3", wav: "Untagged WAV", stems: "Stems (ZIP)", kit: "Kit (ZIP)",
};

function summary(c: FileCheck | undefined) {
  if (!c) return null;
  const i = c.info;
  return [
    i.kbps && `${i.kbps} kbps`, i.sample_rate && `${Number(i.sample_rate) / 1000} kHz`, i.bit_depth && `${i.bit_depth}-bit`,
    i.seconds && `${Math.floor(Number(i.seconds) / 60)}:${String(Number(i.seconds) % 60).padStart(2, "0")}`,
    i.match != null && `${i.match}% match with preview`, i.audio_files != null && `${i.audio_files} audio files`,
    i.size_mb && `${i.size_mb} MB`,
  ].filter(Boolean).join(" · ");
}

export function CheckBadge({ c }: { c?: FileCheck }) {
  if (!c) return <span className="badge border-white/15 text-muted">Not checked</span>;
  if (!c.ok) return <span className="badge border-henna/60 text-henna">✗ Problem</span>;
  if (c.warnings.length) return <span className="badge border-saffron/50 text-saffron">✓ OK · check note</span>;
  return <span className="badge border-teal/50 text-teal">✓ Checked</span>;
}

/** Shows the automatic check of each buyer file and lets the producer replace or add files. */
export function FileStatus({ kind, id, slots, checks, checkedAt }: {
  kind: "beat" | "kit"; id: string; slots: Slot[]; checks: Record<string, FileCheck> | null; checkedAt: string | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function runCheck() {
    setStatus("Checking your files… this can take a minute.");
    const r = await fetch("/api/files-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id }) })
      .then((x) => x.json()).catch(() => ({ error: "Check will run again later" })) as { problems?: string[]; error?: string };
    setStatus(r.error ? "Couldn't finish the check right now. We'll try again later." : r.problems?.length ? null : "All files look good.");
    if (r.problems?.length) setError(`Still a problem with: ${r.problems.map((p) => LABELS[p] ?? p).join(", ")}. See the notes below.`);
    router.refresh();
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const chosen = slots.map((s) => ({ s, f: fd.get(s.key) as File | null })).filter((x) => x.f && x.f.size > 0);
    if (!chosen.length) return runCheckNow();
    for (const { s, f } of chosen) {
      if (!f!.name.toLowerCase().endsWith(`.${s.ext}`)) return setError(`${s.label} must be a .${s.ext} file.`);
    }
    setBusy(true);
    try {
      for (const { s, f } of chosen) {
        const mb = (f!.size / 1048576).toFixed(1);
        await uploadResumable("masters", s.path, f!, s.mime, (pct) => setStatus(`Uploading ${s.label} (${mb} MB)… ${pct}%`), true);
      }
      const sb = createClient();
      if (kind === "beat") {
        const flags = Object.fromEntries(chosen.map(({ s }) => [`has_${s.key}`, true]));
        const { error: ue } = await sb.from("beats").update(flags).eq("id", id);
        if (ue) throw new Error(ue.message);
      } else {
        const { error: ue } = await sb.from("sound_kits").update({ has_file: true }).eq("id", id);
        if (ue) throw new Error(ue.message);
      }
      form.reset();
      await runCheck();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }
  async function runCheckNow() {
    setBusy(true);
    try { await runCheck(); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Files buyers get</h2>
          <p className="text-sm text-muted">
            We check every file automatically: that it opens, its quality, that it&apos;s the same beat as your preview, and what&apos;s inside ZIPs.
            {checkedAt && <> Last checked {new Date(checkedAt).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })}.</>}
          </p>
        </div>
      </div>
      <div className="space-y-3">
        {slots.map((s) => {
          const c = checks?.[s.key];
          return (
            <div key={s.key} className={`rounded-xl border p-4 ${c && !c.ok ? "border-henna/50 bg-henna/[0.05]" : "border-white/[0.08]"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <b>{s.label}</b>
                {s.has ? <CheckBadge c={c} /> : <span className="badge border-white/15 text-muted">Not uploaded</span>}
                {s.has && c && <span className="text-xs text-muted">{summary(c)}</span>}
              </div>
              {c?.issues.map((t) => <p key={t} className="mt-1 text-sm text-henna">✗ {t}</p>)}
              {c?.warnings.map((t) => <p key={t} className="mt-1 text-sm text-saffron">! {t}</p>)}
              {c && !c.ok && <p className="mt-1 text-xs text-muted">Licences that include this file are paused until you replace it.</p>}
              <details className="mt-2" open={!!c && !c.ok}>
                <summary className="cursor-pointer text-xs text-muted hover:text-sand">{s.has ? "Replace this file" : "Add this file"}</summary>
                <div className="mt-2">
                  <FileDrop name={s.key} kind={s.kind} maxMb={200} accept={s.kind === "zip" ? ".zip,application/zip" : `.${s.ext}`} exts={[s.ext]} title={s.label} hint={s.hint} />
                </div>
              </details>
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="text-sm text-henna">{error}</p>}
      {status && <p className="text-sm text-teal">{status}</p>}
      <button disabled={busy} className="btn-primary disabled:opacity-60">{busy ? "Working…" : "Upload & re-check"}</button>
    </form>
  );
}
