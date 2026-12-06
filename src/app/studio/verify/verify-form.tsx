"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Slot = "front" | "back" | "selfie" | "guardian";
const LABEL: Record<Slot, [string, string]> = {
  front: ["CNIC — front", "All four corners visible, no glare"],
  back: ["CNIC — back", "Same card, back side"],
  selfie: ["Selfie holding your CNIC", "Your face and the card in one photo"],
  guardian: ["Parent / guardian's CNIC (front)", "Needed because you're under 18"],
};

function age(dob: string) {
  if (!dob) return 99;
  const d = new Date(dob);
  const n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
}

export function VerifyForm({ userId, defaults }: { userId: string; defaults: { full_name: string; cnic: string } }) {
  const [files, setFiles] = useState<Partial<Record<Slot, File>>>({});
  const [previews, setPreviews] = useState<Partial<Record<Slot, string>>>({});
  const [dob, setDob] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const minor = age(dob) < 18;
  const slots: Slot[] = minor ? ["front", "back", "selfie", "guardian"] : ["front", "back", "selfie"];

  const pick = (slot: Slot, f: File | undefined) => {
    setError(null);
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setError("Photos must be JPG, PNG or WEBP.");
    if (f.size > 10 * 1048576) return setError("Each photo must be under 10 MB.");
    setFiles((x) => ({ ...x, [slot]: f }));
    setPreviews((x) => ({ ...x, [slot]: URL.createObjectURL(f) }));
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (!fd.get("consent")) return setError("Please confirm the details are yours.");
    const missing = slots.filter((s) => !files[s]);
    if (missing.length) return setError(`Add: ${missing.map((m) => LABEL[m][0]).join(", ")}.`);
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const stamp = Date.now();
    try {
      const paths: Partial<Record<Slot, string>> = {};
      for (const s of slots) {
        const f = files[s]!;
        const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
        const p = `${userId}/${stamp}-${s}.${ext}`;
        const { error: up } = await supabase.storage.from("kyc").upload(p, f, { contentType: f.type, upsert: true });
        if (up) throw new Error(up.message);
        paths[s] = p;
      }
      const { error: rpc } = await supabase.rpc("submit_verification", {
        p_full_name: String(fd.get("full_name") ?? ""),
        p_cnic: String(fd.get("cnic") ?? ""),
        p_dob: dob,
        p_phone: String(fd.get("phone") ?? ""),
        p_front: paths.front, p_back: paths.back, p_selfie: paths.selfie, p_guardian: paths.guardian ?? null,
      });
      if (rpc) throw new Error(rpc.message);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-5 p-6">
      <h2 className="text-xl font-bold">Verify your identity</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="v_name">Full name exactly as on your CNIC</label>
          <input id="v_name" name="full_name" required minLength={3} defaultValue={defaults.full_name} className="input" autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="v_cnic">CNIC number</label>
          <input id="v_cnic" name="cnic" required inputMode="numeric" placeholder="42101-1234567-1" defaultValue={defaults.cnic} className="input font-mono" />
        </div>
        <div>
          <label className="label" htmlFor="v_dob">Date of birth</label>
          <input id="v_dob" name="dob" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} className="input" />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="v_phone">Mobile number</label>
          <input id="v_phone" name="phone" required inputMode="tel" placeholder="0300 1234567" className="input" autoComplete="tel" />
          <p className="mt-1 text-xs text-muted">Use the number registered on your CNIC. Payouts will only go to a JazzCash, Easypaisa or bank account in your CNIC name.</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map((s) => {
          const f = files[s];
          return (
            <label key={s} className={`group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-4 text-center transition ${f ? "border-teal/60 bg-teal/[0.05]" : "border-white/15 hover:border-saffron/60"} ${s === "selfie" ? "sm:col-span-2" : ""}`}>
              <input type="file" accept="image/jpeg,image/png,image/webp" capture={s === "selfie" ? "user" : "environment"} className="sr-only" onChange={(e) => pick(s, e.target.files?.[0])} />
              {f ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previews[s]} alt="" className="mb-2 h-28 rounded-lg object-cover" />
              ) : (
                <svg viewBox="0 0 24 24" className="mb-2 h-8 w-8 text-muted group-hover:text-saffron" fill="none" stroke="currentColor" strokeWidth="1.6">
                  {s === "selfie" ? <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></> : <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2.5" /><path d="M14 10h4M14 14h4M6 16h6" /></>}
                </svg>
              )}
              <span className="text-sm font-semibold">{LABEL[s][0]}</span>
              <span className="text-xs text-muted">{f ? `${f.name} · tap to change` : LABEL[s][1]}</span>
            </label>
          );
        })}
      </div>

      <label className="flex items-start gap-2.5 text-sm text-muted">
        <input type="checkbox" name="consent" className="mt-0.5 h-4 w-4 accent-saffron" />
        These are my real details. I agree SurBazaar may store these photos privately to verify me and prevent fraud.
      </label>
      {error && <p role="alert" className="text-sm text-henna">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full py-3 text-base">{busy ? "Uploading securely…" : "Submit for verification"}</button>
    </form>
  );
}
