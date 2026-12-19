"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { uploadResumable } from "@/lib/upload";
import { BeatFields } from "@/components/beat-fields";
import { FileDrop } from "@/components/file-drop";
import { LICENCE_ORDER, MASTER_FILENAMES, PRICE_CAPS, type LicenceType } from "@/lib/constants";

// Files each licence needs before it can be offered.
// Stems are always optional. Exclusive needs at least one master (WAV or MP3).
const NEEDS: Partial<Record<LicenceType, ("mp3" | "wav")[]>> = {
  basic: ["mp3"],
  premium: ["mp3", "wav"],
  unlimited: ["wav"],
};

const MIME: Record<string, string> = { mp3: "audio/mpeg", wav: "audio/wav", zip: "application/zip", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const ext = (f: File) => f.name.split(".").pop()?.toLowerCase() ?? "";

async function sha256(file: File) {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function UploadForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Mirrors the licence checkboxes and chosen masters so each file can say what it unlocks or is missing.
  const [on, setOn] = useState<LicenceType[]>(["free", "basic", "premium", "unlimited"]);
  const [has, setHas] = useState({ mp3: false, wav: false });

  function sync(form: HTMLFormElement) {
    const el = (n: string) => form.elements.namedItem(n) as HTMLInputElement | null;
    setOn(LICENCE_ORDER.filter((t) => el(`lic_${t}`)?.checked));
    setHas({ mp3: !!el("mp3")?.files?.length, wav: !!el("wav")?.files?.length });
  }
  const label = (t: LicenceType) => t.charAt(0).toUpperCase() + t.slice(1);
  const needFor = (f: "mp3" | "wav") => {
    if (has[f]) return null;
    const list = on.filter((t) => NEEDS[t]?.includes(f)).map(label);
    if (on.includes("exclusive") && !has.mp3 && !has.wav) list.push("Exclusive (MP3 or WAV)");
    return list.length ? `Needed for ${list.join(", ")}` : null;
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const file = (k: string) => {
      const f = fd.get(k);
      return f instanceof File && f.size > 0 ? f : null;
    };
    const preview = file("preview");
    const artwork = file("artwork");
    const masters = { mp3: file("mp3"), wav: file("wav"), stems: file("stems") };

    if (!preview || ext(preview) !== "mp3") return setError("Upload a tagged MP3 preview.");
    if (masters.mp3 && ext(masters.mp3) !== "mp3") return setError("Untagged MP3 must be an .mp3 file.");
    if (masters.wav && ext(masters.wav) !== "wav") return setError("WAV must be a .wav file.");
    if (masters.stems && ext(masters.stems) !== "zip") return setError("Stems must be a single .zip file.");
    if (!fd.get("original")) return setError("Please confirm this beat is your original work.");
    const aiUse = String(fd.get("ai_use") ?? "");
    if (!aiUse) return setError("Tell buyers whether you used AI to make this beat.");
    const aiTool = String(fd.get("ai_tool") ?? "").trim();
    if (aiUse === "yes" && !aiTool) return setError("Name the AI tool you used.");
    if (fd.get("lic_exclusive") && !fd.get("exclusive_free")) return setError("Confirm you haven't sold an exclusive licence for this beat anywhere else.");

    const licences = LICENCE_ORDER.filter((t) => fd.get(`lic_${t}`)).map((t) => ({
      licence_type: t,
      price_pkr: t === "free" ? 0 : Math.floor(Number(fd.get(`price_${t}`)) || 0),
    }));
    if (!licences.length) return setError("Offer at least one licence.");
    if (!licences.some((l) => l.licence_type !== "free")) return setError("Add at least one paid licence (Basic or higher). The free licence can only be offered alongside a paid one.");
    for (const l of licences) {
      if (l.licence_type !== "free" && l.price_pkr < 100) return setError(`Set a price for the ${l.licence_type} licence (at least PKR 100).`);
      const cap = PRICE_CAPS[l.licence_type as keyof typeof PRICE_CAPS];
      if (cap && l.price_pkr > cap) return setError(`The ${l.licence_type} licence can be at most PKR ${cap.toLocaleString()}.`);
      if (l.licence_type === "exclusive" && !masters.wav && !masters.mp3) {
        return setError("The exclusive licence needs an untagged WAV or MP3.");
      }
      const missing = (NEEDS[l.licence_type] ?? []).filter((f) => !masters[f]);
      if (missing.length) return setError(`The ${l.licence_type} licence needs: ${missing.map((m) => m.toUpperCase()).join(", ")}.`);
    }

    setBusy(true);
    const supabase = createClient();
    // Check limits before sending any (possibly large) files.
    const { data: allow } = await supabase.rpc("upload_allowance");
    const a = allow as { can_upload: boolean; verified: boolean; total: number; free_limit: number; daily_cap: number; today: number } | null;
    if (a && !a.can_upload) {
      setBusy(false);
      return setError(
        !a.verified && a.total >= a.free_limit
          ? "VERIFY_REQUIRED"
          : `Daily upload limit reached (${a.daily_cap} per day). Try again tomorrow.`,
      );
    }
    const beatId = crypto.randomUUID();
    const base = `${userId}/${beatId}`;
    const uploaded: { bucket: string; path: string }[] = [];
    const put = async (bucket: string, path: string, f: File) => {
      const mb = (f.size / 1048576).toFixed(1);
      setStatus(`Uploading ${f.name} (${mb} MB)… 0%`);
      await uploadResumable(bucket, path, f, MIME[ext(f)] ?? f.type, (pct) =>
        setStatus(`Uploading ${f.name} (${mb} MB)… ${pct}%`));
      uploaded.push({ bucket, path });
    };

    try {
      setStatus("Checking fingerprint…");
      const hash = await sha256(preview);
      const { data: dup } = await supabase.rpc("hash_owner", { p_hash: hash });
      if (dup === "own") throw new Error("You already uploaded this beat. Open it in Studio → Beats and edit it instead of uploading it again.");
      if (dup === "other") throw new Error("This preview matches a beat another producer already uploaded. If it's yours, DM us on Instagram @surbazaar27.");

      await put("previews", `${base}/preview.mp3`, preview);
      let artworkPath: string | null = null;
      if (artwork) {
        artworkPath = `${base}/artwork.${ext(artwork)}`;
        await put("previews", artworkPath, artwork);
      }
      for (const k of ["mp3", "wav", "stems"] as const) {
        const f = masters[k];
        if (f) await put("masters", `${base}/${MASTER_FILENAMES[k]}`, f);
      }

      setStatus("Saving beat…");
      const bpmRaw = String(fd.get("bpm") ?? "").trim();
      const bpm = bpmRaw === "" ? null : Math.round(Number(bpmRaw));
      const { error: be } = await supabase.from("beats").insert({
        id: beatId,
        producer_id: userId,
        title: String(fd.get("title")).trim(),
        description: String(fd.get("description") ?? "").trim() || null,
        genre: String(fd.get("genre")),
        moods: fd.getAll("moods").map(String),
        instruments: [...fd.getAll("instruments").map(String), ...String(fd.get("instruments_other") ?? "").split(",").map((t) => t.trim()).filter(Boolean)].filter((v, i, a) => a.indexOf(v) === i).slice(0, 20),
        tags: String(fd.get("tags") ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 15),
        bpm,
        musical_key: String(fd.get("musical_key") ?? "") || null,
        ai_generated: aiUse === "yes",
        ai_tool: aiUse === "yes" ? aiTool : null,
        original_confirmed_at: new Date().toISOString(),
        exclusive_free_confirmed_at: fd.get("lic_exclusive") ? new Date().toISOString() : null,
        preview_path: `${base}/preview.mp3`,
        artwork_path: artworkPath,
        has_mp3: !!masters.mp3,
        has_wav: !!masters.wav,
        has_stems: !!masters.stems,
        file_hash: hash,
      });
      if (be) throw new Error(be.message);
      const { error: le } = await supabase.from("beat_licences").insert(licences.map((l) => ({ ...l, beat_id: beatId })));
      if (le) throw new Error(le.message);

      setStatus("Checking the audio against the catalogue…");
      const fp = await fetch("/api/fingerprint", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ beatId }) })
        .then((r) => r.json())
        .catch(() => ({ result: "pending" })) as { result: string; matchTitle?: string };
      if (fp.result === "duplicate") {
        setStatus(null);
        setBusy(false);
        router.refresh();
        return setError(`This audio sounds the same as "${fp.matchTitle}" by another producer, so it was taken down automatically. If it really is your beat, message support with your project file.`);
      }
      if (masters.mp3 || masters.wav || masters.stems) {
        setStatus("Checking your files (quality, same beat as preview, ZIP contents)…");
        const fc = await fetch("/api/files-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "beat", id: beatId }) })
          .then((r) => r.json()).catch(() => ({})) as { problems?: string[] };
        if (fc.problems?.length) {
          // The beat is live, but licences with a bad file are paused: send them to fix it.
          router.push(`/studio/beats/${beatId}`);
          router.refresh();
          return;
        }
      }
      setStatus(fp.result === "similar" ? "Your beat is live. It sounds close to another beat, so our team will take a quick look." : "Done! Your beat is live.");
      router.push(`/beats/${beatId}`);
      router.refresh();
    } catch (err) {
      // Best-effort cleanup of files from a failed upload
      for (const u of uploaded) await supabase.storage.from(u.bucket).remove([u.path]);
      const msg = err instanceof Error ? err.message : "Upload failed";
      setError(msg.includes("VERIFY_REQUIRED") ? "VERIFY_REQUIRED" : msg);
      setStatus(null);
      setBusy(false);
    }
  }

  // Quick presets for the licence checkboxes rendered by BeatFields.
  function preset(e: React.MouseEvent<HTMLButtonElement>, only: "exclusive" | "leases") {
    const form = e.currentTarget.form;
    if (!form) return;
    for (const t of LICENCE_ORDER) {
      const box = form.elements.namedItem(`lic_${t}`) as HTMLInputElement | null;
      if (box) box.checked = only === "exclusive" ? t === "exclusive" : t !== "exclusive";
    }
    sync(form);
  }

  return (
    <form onSubmit={onSubmit} onChange={(e) => sync(e.currentTarget)} className="card space-y-6 p-6">
      <BeatFields />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Quick choice:</span>
        <button type="button" onClick={(e) => preset(e, "exclusive")} className="btn-ghost px-3 py-1 text-xs">Sell exclusive only</button>
        <button type="button" onClick={(e) => preset(e, "leases")} className="btn-ghost px-3 py-1 text-xs">Leases only (no exclusive)</button>
      </div>
      <div className="space-y-5 border-t border-white/[0.07] pt-6">
        <div>
          <h3 className="text-lg font-bold">Files</h3>
          <p className="mt-1 text-sm text-muted">Drag files onto a box or click it. Preview and artwork up to 20 MB; MP3, WAV and stems up to 200 MB.</p>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold tracking-widest text-muted uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-teal" /> Public — everyone can see and hear
          </div>
          <div className="grid gap-3 md:grid-cols-[1.4fr_1fr]">
            <FileDrop name="preview" kind="audio" required maxMb={20} accept=".mp3,audio/mpeg" exts={["mp3"]}
              title="Tagged preview" hint="The MP3 people stream on SurBazaar, with your voice tag in it."
              badges={[{ label: "Streams on your page", tone: "public" }, { label: "Free download", tone: "public" }]} />
            <FileDrop name="artwork" kind="image" square maxMb={20} accept="image/jpeg,image/png,image/webp" exts={["jpg", "jpeg", "png", "webp"]}
              title="Artwork" hint="Square image, at least 1000×1000. We make one for you if you skip it."
              badges={[{ label: "Cover", tone: "public" }]} />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold tracking-widest text-muted uppercase">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 1 1 8 0v3" /></svg>
            Private — only buyers get these, after payment
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <FileDrop name="mp3" maxMb={200} kind="audio" accept=".mp3,audio/mpeg" exts={["mp3"]}
              title="Untagged MP3" hint="Same beat, no voice tag."
              need={needFor("mp3")}
              badges={["Basic", "Premium", "Exclusive"].map((l) => ({ label: l, tone: "private" as const }))} />
            <FileDrop name="wav" maxMb={200} kind="audio" accept=".wav,audio/wav" exts={["wav"]}
              title="Untagged WAV" hint="Full-quality master, no tag."
              need={needFor("wav")}
              badges={["Premium", "Unlimited", "Exclusive"].map((l) => ({ label: l, tone: "private" as const }))} />
            <FileDrop name="stems" maxMb={200} kind="zip" accept=".zip,application/zip" exts={["zip"]}
              title="Stems" hint="All track-outs in one ZIP."
              badges={["Unlimited", "Exclusive"].map((l) => ({ label: l, tone: "private" as const }))} />
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /></svg>
            Private files are never public. Buyers download them through links that expire.
          </p>
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm text-muted">
        <input type="checkbox" name="original" className="mt-1 accent-saffron" />
        This is my original work. All samples are cleared or royalty-free, and it contains no vocals or melodies from
        copyrighted songs (Bollywood, Coke Studio, etc.).
      </label>
      {error === "VERIFY_REQUIRED" ? (
        <div className="rounded-2xl border border-saffron/50 bg-saffron/[0.07] p-4 text-sm">
          <b className="text-saffron">You&apos;ve used your 3 free uploads.</b> Verify your identity (CNIC + selfie, takes 2 minutes) to keep uploading and to withdraw earnings.{" "}
          <Link href="/studio/verify" className="link font-semibold">Verify now →</Link>
        </div>
      ) : error && <p className="text-sm text-henna">{error}</p>}
      {status && <p className="text-sm text-teal">{status}</p>}
      <button type="submit" disabled={busy} className="btn-primary">{busy ? "Uploading…" : "Publish beat"}</button>
    </form>
  );
}
