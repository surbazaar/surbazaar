"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { submitPayment } from "@/app/actions/shop";

export function CopyField({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
      <div className="min-w-0">
        <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</div>
        <div className={`break-all font-mono ${big ? "text-lg font-bold text-sand" : "text-sm"}`}>{value}</div>
      </div>
      <button
        type="button"
        onClick={async () => {
          try { await navigator.clipboard.writeText(value.replace(/\s/g, "")); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ }
        }}
        className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold text-muted transition hover:border-saffron hover:text-saffron"
      >
        {done ? "Copied ✓" : "Copy"}
      </button>
    </div>
  );
}

/** "I've paid" form: transaction ID plus an optional screenshot (uploaded privately). */
export function PaymentProofForm({ orderId, userId, reference }: { orderId: string; userId: string; reference: string | null }) {
  const router = useRouter();
  const [ref, setRef] = useState(reference ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (ref.trim().length < 4) return setMsg({ error: "Enter the transaction ID (TID) from your payment receipt." });
    if (file && file.size > 5 * 1024 * 1024) return setMsg({ error: "Screenshot must be under 5 MB." });
    start(async () => {
      let proof: string | null = null;
      if (file) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        proof = `${userId}/${orderId}-${file.lastModified}.${ext}`;
        const { error } = await createClient().storage.from("payment-proofs").upload(proof, file, { contentType: file.type, upsert: true });
        if (error) return setMsg({ error: "Couldn't upload the screenshot. Try again, or submit just the transaction ID." });
      }
      const res = await submitPayment(orderId, ref, proof);
      setMsg(res);
      if (res.ok) router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="tid">Transaction ID (TID)</label>
        <input id="tid" value={ref} onChange={(e) => setRef(e.target.value)} className="input font-mono" placeholder="e.g. 41239876512" autoComplete="off" />
      </div>
      <div>
        <label className="label" htmlFor="proof">Payment screenshot <span className="font-normal text-muted">(optional, speeds things up)</span></label>
        <input id="proof" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-white/[0.08] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-sand" />
      </div>
      <button disabled={pending} className="btn-primary w-full py-3 disabled:opacity-60">{pending ? "Sending…" : reference ? "Update payment details" : "I've paid — send details"}</button>
      {msg?.error && <p role="alert" className="text-sm text-henna">{msg.error}</p>}
      {msg?.ok && <p className="text-sm text-teal">{msg.ok}</p>}
    </form>
  );
}
