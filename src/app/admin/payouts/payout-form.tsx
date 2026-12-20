"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { processPayout } from "@/app/actions/admin";

/** Mark a payout paid (with TID + transfer screenshot the producer can see) or reject it. */
export function PayoutForm({ payoutId, producerId }: { payoutId: string; producerId: string }) {
  const router = useRouter();
  const [tid, setTid] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  const go = (paid: boolean) => {
    setMsg(null);
    if (paid && !tid.trim() && !file) return setMsg({ error: "Add the TID or the screenshot first." });
    if (!paid && !note.trim()) return setMsg({ error: "Write a reason so the producer knows why." });
    if (file && file.size > 5 * 1024 * 1024) return setMsg({ error: "Screenshot must be under 5 MB." });
    start(async () => {
      let proof: string | null = null;
      if (paid && file) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        proof = `${producerId}/${payoutId}-${Date.now()}.${ext}`;
        const { error } = await createClient().storage.from("payout-proofs").upload(proof, file, { contentType: file.type, upsert: true });
        if (error) return setMsg({ error: "Couldn't upload the screenshot: " + error.message });
      }
      const res = await processPayout(payoutId, paid, note, paid ? tid : "", proof);
      setMsg(res);
      if (res?.ok) router.refresh();
    });
  };

  return (
    <div className="flex min-w-[230px] flex-col gap-1.5">
      <input value={tid} onChange={(e) => setTid(e.target.value)} placeholder="Transaction ID (TID)" className="input font-mono" autoComplete="off" />
      <label className="cursor-pointer rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs text-muted transition hover:border-saffron hover:text-saffron">
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {file ? <span className="text-sand">📎 {file.name}</span> : "📷 Attach transfer screenshot"}
      </label>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (or reason if rejecting)" className="input" />
      <div className="flex gap-1">
        <button type="button" disabled={pending} onClick={() => go(true)} className="btn-primary disabled:opacity-60">{pending ? "Saving…" : "Mark paid"}</button>
        <button type="button" disabled={pending} onClick={() => go(false)} className="btn-danger disabled:opacity-60">Reject</button>
      </div>
      {msg?.error && <p role="alert" className="text-xs text-henna">{msg.error}</p>}
      {msg?.ok && <p className="text-xs text-teal">{msg.ok}</p>}
    </div>
  );
}
