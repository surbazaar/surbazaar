"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { saveBilling } from "@/app/actions/shop";
import { Submit } from "@/components/forms";
import { LICENCES, PROVINCES, USAGE, type LicenceType } from "@/lib/constants";
import type { LicenceTerms } from "@/lib/licence-terms";

export type Billing = {
  account_type: "individual" | "business"; first_name: string; last_name: string; business_name: string | null; phone: string;
  street: string; unit: string | null; city: string; province: string; country: string; postal_code: string | null;
};

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`card w-full animate-rise p-7 ${wide ? "max-w-2xl" : "max-w-xl"}`}>
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-white/5 hover:text-sand">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** "Billing and licensing information" bar with the Billing Address modal. */
export function BillingSection({ billing, email, autoOpen }: { billing: Billing | null; email: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(!!autoOpen && !billing);
  const name = billing ? (billing.account_type === "business" ? billing.business_name : `${billing.first_name} ${billing.last_name}`.trim()) : null;
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">Billing and licensing information</h2>
          {billing ? (
            <p className="mt-1 text-sm text-muted">
              Licences issued to <b className="text-sand">{name}</b> · {billing.phone} · {billing.city}, {billing.province}
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted">Add your details once — they&apos;re printed on your licence PDFs.</p>
          )}
        </div>
        <button onClick={() => setOpen(true)} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 py-2 text-sm font-bold hover:bg-white/[0.14]">
          {billing ? "Edit" : <><span className="text-lg leading-none">+</span> Add info</>}
        </button>
      </div>
      {open && <BillingModal billing={billing} email={email} onClose={() => setOpen(false)} />}
    </div>
  );
}

export function BillingModal({ billing, email, onClose }: { billing: Billing | null; email: string; onClose: () => void }) {
  const [state, action] = useActionState(saveBilling, null);
  const [type, setType] = useState<"individual" | "business">(billing?.account_type ?? "individual");
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) { router.refresh(); onClose(); }
  }, [state, router, onClose]);
  return (
    <Modal title="Billing Address" onClose={onClose}>
      <form action={action} className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Account type:</legend>
          <div className="flex gap-6">
            {(["individual", "business"] as const).map((t) => (
              <label key={t} className="flex cursor-pointer items-center gap-2 text-sm capitalize">
                <input type="radio" name="account_type" value={t} checked={type === t} onChange={() => setType(t)} className="h-4 w-4 accent-saffron" />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
        {type === "business" && (
          <div><L htmlFor="b_business">Business / label name</L><input id="b_business" name="business_name" required defaultValue={billing?.business_name ?? ""} className="input" /></div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div><L htmlFor="b_first">First name</L><input id="b_first" name="first_name" required defaultValue={billing?.first_name} className="input" autoComplete="given-name" /></div>
          <div><L htmlFor="b_last">Last name</L><input id="b_last" name="last_name" defaultValue={billing?.last_name} className="input" autoComplete="family-name" /></div>
          <div><L htmlFor="b_phone">Phone number</L><input id="b_phone" name="phone" required inputMode="tel" placeholder="0300 1234567" defaultValue={billing?.phone} className="input" autoComplete="tel" /></div>
          <div><L htmlFor="b_email">Email address</L><input id="b_email" value={email} disabled className="input opacity-60" /></div>
        </div>
        <div><L htmlFor="b_street">Street address</L><input id="b_street" name="street" required defaultValue={billing?.street} className="input" autoComplete="street-address" /></div>
        <div><L htmlFor="b_unit">Unit/Apartment</L><input id="b_unit" name="unit" placeholder="Add unit/apartment" defaultValue={billing?.unit ?? ""} className="input" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><L htmlFor="b_city">City</L><input id="b_city" name="city" required defaultValue={billing?.city} className="input" autoComplete="address-level2" /></div>
          <div><L htmlFor="b_province">Province</L>
            <select id="b_province" name="province" required defaultValue={billing?.province ?? ""} className="input">
              <option value="" disabled>Choose…</option>
              {PROVINCES.map((p) => <option key={p}>{p}</option>)}
              {billing?.province && !PROVINCES.includes(billing.province) && <option>{billing.province}</option>}
            </select>
          </div>
          <div><L htmlFor="b_country">Country</L>
            <select id="b_country" name="country" defaultValue={billing?.country ?? "Pakistan"} className="input">
              {["Pakistan", "United Arab Emirates", "Saudi Arabia", "United Kingdom", "United States", "Canada", "Other"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div><L htmlFor="b_postal">ZIP/Postal code</L><input id="b_postal" name="postal_code" defaultValue={billing?.postal_code ?? ""} className="input" autoComplete="postal-code" /></div>
        </div>
        {state?.error && <p role="alert" className="text-sm text-henna">{state.error}</p>}
        <Submit className="btn-primary w-full rounded-lg py-3 text-base">Save</Submit>
      </form>
    </Modal>
  );
}

function L({ children, htmlFor }: { children: React.ReactNode; htmlFor: string }) {
  return <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold">{children}</label>;
}

export function ReviewLicence({ type, producer, title, terms }: { type: LicenceType; producer: string; title: string; terms?: LicenceTerms }) {
  const [open, setOpen] = useState(false);
  const info = LICENCES[type];
  return (
    <>
      <button onClick={() => setOpen(true)} className="text-sm font-semibold text-saffron hover:underline">Review License</button>
      {open && (
        <Modal title={info.name} onClose={() => setOpen(false)} wide>
          <p className="text-sm text-muted">For <b className="text-sand">{title}</b> by {producer} · Files: {info.files}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {(terms?.usage ?? USAGE[type]).map((u) => <div key={u.text} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-sm">{u.text}</div>)}
          </div>
          <ul className="mt-5 list-disc space-y-1.5 pl-5 text-sm text-muted">
            {(terms?.terms ?? info.terms).map((t) => <li key={t}>{t.replace("{producer}", producer)}</li>)}
          </ul>
          <Link href="/licences" className="mt-5 inline-block text-sm text-saffron hover:underline">Compare all licences →</Link>
        </Modal>
      )}
    </>
  );
}

export function CouponToggle({ current, status }: { current: string; status: "applied" | "invalid" | null }) {
  const [open, setOpen] = useState(!!current);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-sm font-semibold text-saffron hover:underline">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 12.5 12.5 20a1.5 1.5 0 0 1-2.1 0L4 13.6V4h9.6l6.4 6.4a1.5 1.5 0 0 1 0 2.1ZM8 8h.01" /></svg>
        Apply Coupon
      </button>
    );
  }
  return (
    <form className="flex items-center gap-2">
      <input name="coupon" defaultValue={current} placeholder="Code" autoFocus className="input w-32 py-1.5 font-mono uppercase" />
      <button className="rounded-lg bg-white/[0.08] px-3 py-1.5 text-sm font-bold hover:bg-white/[0.14]">Apply</button>
      {status === "applied" && <span className="text-xs text-teal">Applied ✓</span>}
      {status === "invalid" && <span className="text-xs text-henna">Not valid here</span>}
    </form>
  );
}
