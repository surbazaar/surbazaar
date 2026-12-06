"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { uploadResumable } from "@/lib/upload";
import { KIT_TYPES } from "@/components/beat-card";
import { GENRES } from "@/lib/constants";

const ext = (f: File) => f.name.split(".").pop()?.toLowerCase() ?? "";

async function sha256(file: File) {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function KitUploadForm({ userId }: { userId: string }) {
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
    const zip = file("zip");
    const preview = file("preview");
    const artwork = file("artwork");
    if (!zip || ext(zip) !== "zip") return setError("Upload the kit as one .zip file.");
    if (preview && ext(preview) !== "mp3") return setError("The demo must be an MP3.");
    if (!fd.get("original")) return setError("Please confirm you own all sounds in this kit.");
    const price = Math.floor(Number(fd.get("price_pkr")) || 0);
    if (price < 0) return setError("Price can't be negative.");

    setBusy(true);
    const sb = createClient();
    const kitId = crypto.randomUUID();
    const base = `${userId}/kits/${kitId}`;
    const uploaded: { bucket: string; path: string }[] = [];
    const put = async (bucket: string, path: string, f: File, type: string) => {
      const mb = (f.size / 1048576).toFixed(1);
      setStatus(`Uploading ${f.name} (${mb} MB)… 0%`);
      await uploadResumable(bucket, path, f, type, (pct) => setStatus(`Uploading ${f.name} (${mb} MB)… ${pct}%`));
      uploaded.push({ bucket, path });
    };
    try {
      setStatus("Checking fingerprint…");
      const hash = await sha256(zip);
      await put("masters", `${base}/kit.zip`, zip, "application/zip");
      let previewPath: string | null = null;
      if (preview) { previewPath = `${base}/preview.mp3`; await put("previews", previewPath, preview, "audio/mpeg"); }
      let artworkPath: string | null = null;
      if (artwork) {
        artworkPath = `${base}/artwork.${ext(artwork)}`;
        await put("previews", artworkPath, artwork, artwork.type || "image/jpeg");
      }
      setStatus("Saving kit…");
      const { error: ke } = await sb.from("sound_kits").insert({
        id: kitId,
        producer_id: userId,
        title: String(fd.get("title")).trim(),
        description: String(fd.get("description") ?? "").trim() || null,
        kit_type: String(fd.get("kit_type")),
        genre: String(fd.get("genre") ?? "") || null,
        tags: String(fd.get("tags") ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 15),
        price_pkr: price,
        preview_path: previewPath,
        artwork_path: artworkPath,
        has_file: true,
        file_hash: hash,
      });
      if (ke) throw new Error(ke.message);
      router.push(`/kits/${kitId}`);
      router.refresh();
    } catch (err) {
      for (const u of uploaded) await sb.storage.from(u.bucket).remove([u.path]);
      const msg = err instanceof Error ? err.message : "Upload failed";
      setError(msg.includes("VERIFY_REQUIRED") ? "VERIFY_REQUIRED" : msg);
      setStatus(null);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-5 p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="title">Kit name</label>
          <input id="title" name="title" required maxLength={100} className="input" placeholder="Desi Drums Vol. 1" />
        </div>
        <div>
          <label className="label" htmlFor="kit_type">Type</label>
          <select id="kit_type" name="kit_type" className="input">
            {Object.entries(KIT_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="genre">Genre</label>
          <select id="genre" name="genre" className="input">
            <option value="">—</option>
            {GENRES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="price_pkr">Price (PKR, 0 = free)</label>
          <input id="price_pkr" name="price_pkr" type="number" min={0} step={50} defaultValue={2500} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="tags">Tags (comma separated)</label>
          <input id="tags" name="tags" className="input" placeholder="dhol, tabla, 808" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="description">What&apos;s inside</label>
        <textarea id="description" name="description" rows={4} maxLength={2000} className="input" placeholder="40 dhol one-shots, 15 tabla loops (90–140 BPM), 10 808s…" />
      </div>
      <div className="space-y-3 border-t border-white/[0.07] pt-5">
        <FileInput name="zip" label="Kit ZIP (private — delivered to buyers)" accept=".zip,application/zip" required />
        <FileInput name="preview" label="Demo MP3 (public preview, optional)" accept=".mp3,audio/mpeg" />
        <FileInput name="artwork" label="Cover art (square JPG/PNG, optional)" accept="image/jpeg,image/png,image/webp" />
        <p className="text-xs text-muted">Max 50 MB per file on the current plan.</p>
      </div>
      <label className="flex items-start gap-2 text-sm text-muted">
        <input type="checkbox" name="original" className="mt-1 accent-saffron" />
        I made or own the rights to every sound in this kit, and none are taken from other sample packs or songs.
      </label>
      {error === "VERIFY_REQUIRED" ? (
        <div className="rounded-2xl border border-saffron/50 bg-saffron/[0.07] p-4 text-sm">
          <b className="text-saffron">You&apos;ve used your 3 free uploads.</b> Verify your identity to keep uploading.{" "}
          <Link href="/studio/verify" className="link font-semibold">Verify now →</Link>
        </div>
      ) : error && <p className="text-sm text-henna">{error}</p>}
      {status && <p className="text-sm text-teal">{status}</p>}
      <button type="submit" disabled={busy} className="btn-primary">{busy ? "Uploading…" : "Publish kit"}</button>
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
