"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Uploads a profile image to the public bucket and saves its path on the producer profile. */
export function ImageUpload({ userId, field, label, current, wide }: {
  userId: string; field: "avatar_path" | "banner_path"; label: string; current: string | null; wide?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(current);
  const router = useRouter();

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setError("Use a JPG, PNG or WEBP image.");
    if (f.size > 5 * 1024 * 1024) return setError("Image must be under 5 MB.");
    setBusy(true);
    const sb = createClient();
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/profile/${field === "avatar_path" ? "avatar" : "banner"}-${Date.now()}.${ext}`;
    const { error: ue } = await sb.storage.from("previews").upload(path, f, { contentType: f.type });
    if (ue) {
      setBusy(false);
      return setError(ue.message);
    }
    const { error: pe } = await sb.from("producer_profiles").update({ [field]: path }).eq("user_id", userId);
    setBusy(false);
    if (pe) return setError(pe.message);
    setPreview(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/previews/${path}`);
    router.refresh();
  }

  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex items-center gap-4">
        <div className={`overflow-hidden border border-line bg-panel-2 ${wide ? "h-20 w-56 rounded-xl" : "h-20 w-20 rounded-full"}`}>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <label className="btn-ghost cursor-pointer">
          {busy ? "Uploading…" : "Choose image"}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onChange} disabled={busy} className="sr-only" />
        </label>
      </div>
      {error && <p className="mt-1 text-sm text-henna">{error}</p>}
    </div>
  );
}
