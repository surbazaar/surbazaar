"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { uploadResumable } from "@/lib/upload";
import { BeatFields } from "@/components/beat-fields";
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

    const licences = LICENCE_ORDER.filter((t) => fd.get(`lic_${t}`)).map((t) => ({
      licence_type: t,
      price_pkr: t === "free" ? 0 : Math.floor(Number(fd.get(`price_${t}`)) || 0),
    }));
    if (!licences.length) return setError("Offer at least one licence.");
    for (const l of licences) {
      if (l.licence_type !== "free" && l.price_pkr <= 0) return setError(`Set a price for the ${l.licence_type} licence.`);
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
      const { data: dup } = await supabase.rpc("hash_in_use", { p_hash: hash });
      if (dup) throw new Error("This preview matches a file another producer already uploaded. If it's yours, contact support.");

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
        ai_generated: !!fd.get("ai_generated"),
        ai_tool: String(fd.get("ai_tool") ?? "").trim() || null,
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
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-6 p-6">
      <BeatFields />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Quick choice:</span>
        <button type="button" onClick={(e) => preset(e, "exclusive")} className="btn-ghost px-3 py-1 text-xs">Sell exclusive only</button>
        <button type="button" onClick={(e) => preset(e, "leases")} className="btn-ghost px-3 py-1 text-xs">Leases only (no exclusive)</button>
      </div>
      <div className="space-y-3 border-t border-white/[0.07] pt-5">
        <span className="label">Files</span>
        <FileInput name="preview" label="Tagged preview MP3 (public, with your voice tag)" accept=".mp3,audio/mpeg" required />
        <FileInput name="artwork" label="Artwork (square JPG/PNG, optional)" accept="image/jpeg,image/png,image/webp" />
        <FileInput name="mp3" label="Untagged MP3 (private — Basic, Premium; or Exclusive)" accept=".mp3,audio/mpeg" />
        <FileInput name="wav" label="Untagged WAV (private — Premium, Unlimited, Exclusive)" accept=".wav,audio/wav" />
        <FileInput name="stems" label="Stems as one ZIP (optional — included with Unlimited & Exclusive if you add them)" accept=".zip,application/zip" />
        <p className="text-xs text-muted">Private files are only delivered to buyers through expiring links. Max 50 MB per file for now.</p>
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

function FileInput({ name, label, accept, required }: { name: string; label: string; accept: string; required?: boolean }) {
  return (
    <div>
      <label className="mb-1 block text-sm" htmlFor={name}>{label}{required && <span className="text-henna"> *</span>}</label>
      <input id={name} name={name} type="file" accept={accept} required={required} className="block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-white/[0.04] file:px-4 file:py-2 file:text-sand hover:file:bg-line" />
    </div>
  );
}
