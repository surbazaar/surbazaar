import { TrackOnMount } from "@/components/track-on-mount";
import { redirectAdmin } from "@/lib/admin-guard";
import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { placeOrder } from "@/app/actions/shop";
import { ActionForm, Submit } from "@/components/forms";
import { requireUser } from "@/lib/auth";
import { INSTAGRAM, LICENCES, PAYMENT_METHODS, type LicenceType } from "@/lib/constants";
import { pkr } from "@/lib/utils";

export const metadata = { title: "Checkout" };

type Line = { kind: "beat" | "kit"; item_id: string; title: string; producer_name: string; licence_type: LicenceType | null; list_price: number; discount: number; price: number; available: boolean };
type Quote = { items: Line[]; subtotal: number; discount: number; total: number; coupon: "applied" | "invalid" | null };

const BADGE: Record<string, string> = {
  jazzcash: "bg-gradient-to-br from-red-500 to-amber-500",
  easypaisa: "bg-gradient-to-br from-emerald-400 to-green-700",
  raast: "bg-gradient-to-br from-teal-400 to-cyan-700",
  bank_transfer: "bg-gradient-to-br from-zinc-400 to-zinc-700",
};
const SHORT: Record<string, string> = { jazzcash: "JC", easypaisa: "EP", raast: "R", bank_transfer: "BANK" };
const LOGO: Record<string, string> = { easypaisa: "/pay/easypaisa.png", raast: "/pay/raast.png" };

function MethodIcon({ id }: { id: string }) {
  if (LOGO[id]) return <img src={LOGO[id]} alt="" className="h-11 w-11 shrink-0 rounded-lg bg-white object-contain" />;
  if (id === "bank_transfer")
    return (
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white text-ink">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
          <path d="M12 2 2 7v2h20V7L12 2Z" /><path d="M4 10h3v8H4zM10.5 10h3v8h-3zM17 10h3v8h-3z" /><path d="M2 19h20v3H2z" />
        </svg>
      </span>
    );
  return <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[10px] font-black text-white ${BADGE[id]}`}>{SHORT[id]}</span>;
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ coupon?: string }> }) {
  await redirectAdmin();
  const { coupon = "" } = await searchParams;
  const { supabase, user, profile } = await requireUser("/checkout");
  const [{ data }, { data: billing }, { data: s }] = await Promise.all([
    supabase.rpc("cart_quote", { p_coupon: coupon.trim() || null }),
    supabase.from("buyer_billing").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("site_settings").select("iban, raast_id, jazzcash, easypaisa").single(),
  ]);
  const quote = (data ?? { items: [], subtotal: 0, discount: 0, total: 0, coupon: null }) as Quote;
  if (!quote.items.length) redirect("/cart");
  if (!billing) redirect("/cart?billing=1");
  if (quote.items.some((i) => !i.available)) redirect("/cart");
  const free = quote.total === 0;
  const country = (await headers()).get("x-vercel-ip-country");
  const abroad = !!country && country !== "PK";
  const configured: Record<string, boolean> = { jazzcash: !!s?.jazzcash, easypaisa: !!s?.easypaisa, raast: !!s?.raast_id, bank_transfer: !!s?.iban };
  const licensee = billing.account_type === "business" ? billing.business_name : `${billing.first_name} ${billing.last_name}`.trim();

  return (
    <div className="space-y-8">
      <TrackOnMount event="begin_checkout" params={{ currency: "PKR", value: quote.total,
        items: quote.items.map((i) => ({ item_id: i.item_id, item_name: i.title, item_variant: i.licence_type ?? "kit", item_category: i.kind, price: i.price, quantity: 1 })) }} />
      {/* steps */}
      <ol className="flex items-center gap-3 pt-2 text-sm">
        {[["Cart", true], ["Checkout", true], ["Pay & download", false]].map(([label, done], i) => (
          <li key={label as string} className="flex items-center gap-3">
            {i > 0 && <span className={`h-px w-8 sm:w-16 ${done ? "bg-saffron" : "bg-white/15"}`} />}
            <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${i === 1 ? "bg-saffron text-ink" : done ? "bg-saffron/20 text-saffron" : "bg-white/10 text-muted"}`}>{i === 0 ? "✓" : i + 1}</span>
            <span className={i === 1 ? "font-semibold" : "text-muted"}>{label}</span>
          </li>
        ))}
      </ol>
      <h1 className="h-display text-3xl sm:text-4xl">Checkout</h1>

      <ActionForm action={placeOrder} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <input type="hidden" name="coupon" value={quote.coupon === "applied" ? coupon : ""} />
        <div className="space-y-6">
          {/* Payment method */}
          <section className="card p-6">
            <h2 className="text-xl font-bold">{free ? "No payment needed" : "Payment method"}</h2>
            {free ? (
              <>
                <input type="hidden" name="method" value="bank_transfer" />
                <p className="mt-2 text-sm text-muted">Everything in your order is free. Your licences and downloads unlock as soon as you place the order.</p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted">Pay in PKR. After you place the order we show the account details and your order number to use as the reference.</p>
                {abroad && (
                  <a href={INSTAGRAM.dm} target="_blank" rel="noopener noreferrer"
                    className="mt-4 flex items-start gap-3 rounded-xl border border-saffron/30 bg-saffron/[0.07] p-4 text-sm transition hover:border-saffron/60">
                    <span aria-hidden="true" className="text-lg leading-none">🌍</span>
                    <span>
                      <span className="font-semibold">Buying from outside Pakistan?</span>{" "}
                      <span className="text-muted">Message us on Instagram and we&apos;ll send you a link to pay by card.</span>{" "}
                      <span className="font-semibold text-saffron">Message @{INSTAGRAM.handle} →</span>
                    </span>
                  </a>
                )}
                <div role="radiogroup" className="mt-5 grid gap-3 sm:grid-cols-2">
                  {(PAYMENT_METHODS.some((m) => configured[m.id]) ? PAYMENT_METHODS.filter((m) => configured[m.id]) : PAYMENT_METHODS).map((m, i) => (
                    <label key={m.id} className="group relative flex cursor-pointer items-center gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 transition hover:border-white/25 has-[:checked]:border-saffron has-[:checked]:bg-saffron/[0.07] has-[:checked]:shadow-[0_0_0_1px_rgb(255_139_26/0.5)]">
                      <input type="radio" name="method" value={m.id} defaultChecked={i === 0} required className="peer sr-only" />
                      <MethodIcon id={m.id} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">{m.name}</span>
                        <span className="block text-xs text-muted">{m.hint}</span>
                        {!configured[m.id] && <span className="mt-0.5 block text-[11px] text-saffron">Details shared after you order</span>}
                      </span>
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-white/25 peer-checked:border-saffron peer-checked:[&>span]:block">
                        <span className="hidden h-2.5 w-2.5 rounded-full bg-saffron" />
                      </span>
                    </label>
                  ))}
                  <div className="flex items-center gap-4 rounded-xl border border-dashed border-white/[0.08] p-4 opacity-60 sm:col-span-2">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white/10">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></svg>
                    </span>
                    <span><span className="block font-bold">Debit or credit card</span><span className="block text-xs text-muted">Coming soon</span></span>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Billing */}
          <section className="card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold">Billing details</h2>
              <Link href="/cart?billing=1" className="rounded-lg bg-white/[0.08] px-3 py-1.5 text-sm font-bold hover:bg-white/[0.14]">Edit</Link>
            </div>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">Licensee (printed on licences)</dt><dd className="font-semibold">{licensee}</dd></div>
              <div><dt className="text-muted">Email</dt><dd>{profile.email ?? user.email}</dd></div>
              <div><dt className="text-muted">Phone</dt><dd>{billing.phone}</dd></div>
              <div><dt className="text-muted">Address</dt><dd>{[billing.street, billing.unit, billing.city, billing.province, billing.postal_code, billing.country].filter(Boolean).join(", ")}</dd></div>
            </dl>
          </section>
        </div>

        {/* Summary */}
        <aside className="card space-y-5 p-6 lg:sticky lg:top-24">
          <h2 className="text-xl font-bold">Order summary</h2>
          <ul className="space-y-3">
            {quote.items.map((i) => (
              <li key={`${i.kind}-${i.item_id}`} className="flex justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{i.title}</span>
                  <span className="block text-xs text-muted">{i.producer_name} · {i.kind === "kit" ? "Sound kit" : LICENCES[i.licence_type!].name}</span>
                </span>
                <span className="shrink-0">{pkr(i.price)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t border-white/[0.07] pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Items total</dt><dd>{pkr(quote.subtotal)}</dd></div>
            {quote.discount > 0 && <div className="flex justify-between text-teal"><dt>Discount ({coupon.toUpperCase()})</dt><dd>− {pkr(quote.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-muted">Service fee</dt><dd className="text-teal">Free</dd></div>
            <div className="flex items-baseline justify-between pt-2"><dt className="text-lg font-bold text-teal">Total</dt><dd className="h-display text-2xl text-teal">{pkr(quote.total)}</dd></div>
          </dl>
          <p className="text-xs text-muted">Checking out as <b className="text-sand">{profile.email ?? user.email}</b></p>
          <label className="flex items-start gap-2.5 text-sm text-muted">
            <input type="checkbox" name="adult" required className="mt-0.5 h-4 w-4 accent-saffron" />
            I confirm I am 18 or older (or have a parent&apos;s permission).
          </label>
          <label className="flex items-start gap-2.5 text-sm text-muted">
            <input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 accent-saffron" />
            <span>I accept the <Link href="/licences" className="text-saffron underline">licence terms</Link> and <Link href="/terms#refunds" className="text-saffron underline">refund policy</Link>.</span>
          </label>
          <Submit className="btn-primary w-full rounded-full py-3.5 text-base">{free ? "Get my free items" : `Place order · ${pkr(quote.total)}`}</Submit>
          <Link href="/cart" className="block text-center text-sm text-muted hover:text-sand">← Back to cart</Link>
        </aside>
      </ActionForm>
    </div>
  );
}
