"use client";

import { track } from "@/lib/track";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addLicenceToCart } from "@/app/actions/shop";
import { LICENCES, USAGE, type LicenceType } from "@/lib/constants";
import { pkr } from "@/lib/utils";
import type { ProducerTerms } from "@/lib/licence-terms";

export type Offer = { type: LicenceType; price: number };

const ICON: Record<string, React.ReactNode> = {
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  stream: <path d="M5 12a7 7 0 0 1 14 0M8.5 12a3.5 3.5 0 0 1 7 0M12 12v.01M3 19h18" />,
  video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  live: <path d="M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm10-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />,
  radio: <><rect x="3" y="8" width="18" height="12" rx="2" /><path d="m7 8 10-5M7 14h4M15 14h.01" /></>,
  own: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4" />,
};

export function LicencePicker({ beatId, title, offers, hasFree, terms }: { beatId: string; title: string; offers: Offer[]; hasFree: boolean; terms?: ProducerTerms }) {
  const preferred = offers.find((o) => o.type === "premium") ?? offers[0];
  const [sel, setSel] = useState<LicenceType | null>(preferred?.type ?? (hasFree ? "free" : null));
  const [termsOpen, setTermsOpen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"add" | "buy" | null>(null);
  const router = useRouter();
  const chosen = offers.find((o) => o.type === sel);

  const go = (buyNow: boolean) => {
    if (!chosen) return;
    setError(null);
    setMode(buyNow ? "buy" : "add");
    start(async () => {
      const r = await addLicenceToCart(beatId, chosen.type, buyNow);
      if (r?.error) setError(r.error);
      else if (r?.ok) {
        track("add_to_cart", { currency: "PKR", value: chosen.price, items: [{ item_id: beatId, item_name: title, item_variant: chosen.type, price: chosen.price, quantity: 1 }] });
        setToast(`${title} was added to your cart.`); router.refresh();
      }
    });
  };

  const cards: { type: LicenceType; price: number }[] = [...offers, ...(hasFree ? [{ type: "free" as LicenceType, price: 0 }] : [])];

  return (
    <section id="licences" className="card scroll-mt-24 p-6">
      <div className="flex flex-wrap items-center gap-4 border-b border-white/[0.07] pb-5">
        <h2 className="text-2xl font-bold">Licensing</h2>
        <div className="ml-auto flex items-center gap-3">
          {sel !== "free" && chosen && (
            <div className="mr-1 text-right leading-tight">
              <div className="text-xs text-muted">Total:</div>
              <div className="h-display text-xl">{pkr(chosen.price)}</div>
            </div>
          )}
          {sel === "free" ? (
            <a href="#free" className="btn-primary rounded-lg px-5 py-2.5">Get free licence</a>
          ) : (
            <>
              <button onClick={() => go(false)} disabled={!chosen || pending} className="rounded-lg bg-white/[0.08] px-5 py-2.5 text-sm font-bold transition hover:bg-white/[0.14] disabled:opacity-50">
                {pending && mode === "add" ? "Adding…" : "Add to Cart"}
              </button>
              <button onClick={() => go(true)} disabled={!chosen || pending} className="btn-primary rounded-lg px-5 py-2.5">
                {pending && mode === "buy" ? "Please wait…" : "Buy now"}
              </button>
            </>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-henna">{error}</p>}

      <div role="radiogroup" aria-label="Licence" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((o) => {
          const info = LICENCES[o.type];
          const on = sel === o.type;
          return (
            <button key={o.type} role="radio" aria-checked={on} onClick={() => setSel(o.type)}
              className={`relative rounded-xl border p-4 text-left transition ${on ? "border-saffron bg-saffron/[0.08] shadow-[0_0_0_1px_rgb(255_139_26/0.5)]" : "border-white/[0.08] bg-white/[0.02] hover:border-white/25"}`}>
              {on && <span className="absolute top-3 right-3 text-saffron" aria-hidden>★</span>}
              <div className="pr-6 text-sm font-bold tracking-wide uppercase">{info.name}</div>
              <div className="mt-2 font-semibold">{o.type === "free" ? "Free" : pkr(o.price)}</div>
              <div className="mt-1 text-xs text-muted uppercase">{o.type === "free" ? "Tagged MP3" : info.files}</div>
              {o.type === "exclusive" && <div className="mt-2 text-[11px] font-semibold text-henna">One buyer only — removed from sale</div>}
            </button>
          );
        })}
      </div>

      {sel && (
        <div className="mt-6 border-t border-white/[0.07] pt-5">
          <button onClick={() => setTermsOpen((o) => !o)} className="flex w-full items-center justify-between text-left" aria-expanded={termsOpen}>
            <h3 className="text-xl font-bold">Usage Terms</h3>
            <svg viewBox="0 0 24 24" className={`h-5 w-5 transition ${termsOpen ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 15 6-6 6 6" /></svg>
          </button>
          {termsOpen && (
            <div className="mt-4">
              <div className="text-sm font-bold uppercase">{LICENCES[sel].name}{chosen ? ` (${pkr(chosen.price)})` : ""}</div>
              <div className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {(terms?.[sel]?.usage ?? USAGE[sel]).map((u) => (
                  <div key={u.text} className="flex items-center gap-3 text-sm text-muted">
                    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-sand" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{ICON[u.icon]}</svg>
                    {u.text}
                  </div>
                ))}
              </div>
              {terms?.[sel] && (
                <ul className="mt-5 list-disc space-y-1 pl-5 text-xs text-muted">
                  {terms[sel]!.terms.map((t) => <li key={t}>{t}</li>)}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">You get a signed licence PDF with your name and a verification code as soon as payment is confirmed.</p>
              <Link href="/licences" className="mt-2 inline-block text-xs text-muted hover:text-saffron">How licences work →</Link>
            </div>
          )}
        </div>
      )}

      {toast && (
        <div role="status" className="fixed bottom-24 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 animate-rise items-center gap-4 rounded-xl border border-white/10 bg-panel px-5 py-3.5 text-sm shadow-2xl shadow-black/70">
          <span>{toast}</span>
          <Link href="/cart" className="font-semibold text-saffron hover:underline">View cart</Link>
          <span className="h-5 w-px bg-white/15" />
          <button onClick={() => setToast(null)} className="font-bold hover:text-saffron">OK</button>
        </div>
      )}
    </section>
  );
}
