import { redirectAdmin } from "@/lib/admin-guard";
import Link from "next/link";
import { Artwork } from "@/components/beat-card";
import { BillingSection, CouponToggle, ReviewLicence, type Billing } from "@/components/cart-ui";
import { EmptyState } from "@/components/page-header";
import { TrackPlayButton } from "@/components/player";
import { removeFromCart } from "@/app/actions/shop";
import { requireUser } from "@/lib/auth";
import { LICENCES, type LicenceType } from "@/lib/constants";
import { pkr, publicUrl } from "@/lib/utils";
import type { ProducerTerms } from "@/lib/licence-terms";

export const metadata = { title: "Cart" };

type Line = {
  kind: "beat" | "kit"; item_id: string; title: string; producer_name: string; licence_type: LicenceType | null;
  list_price: number; discount: number; price: number; available: boolean;
};
type Quote = { items: Line[]; subtotal: number; discount: number; total: number; coupon: "applied" | "invalid" | null };

export default async function CartPage({ searchParams }: { searchParams: Promise<{ coupon?: string; billing?: string }> }) {
  await redirectAdmin();
  const { coupon = "", billing: openBilling } = await searchParams;
  const { supabase, user, profile } = await requireUser("/cart");
  const [{ data }, { data: billing }] = await Promise.all([
    supabase.rpc("cart_quote", { p_coupon: coupon.trim() || null }),
    supabase.from("buyer_billing").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  const quote = (data ?? { items: [], subtotal: 0, discount: 0, total: 0, coupon: null }) as Quote;
  const items = quote.items;
  const blocked = items.some((i) => !i.available);

  const beatIds = items.filter((i) => i.kind === "beat").map((i) => i.item_id);
  const kitIds = items.filter((i) => i.kind === "kit").map((i) => i.item_id);
  const [{ data: beats }, { data: kits }] = await Promise.all([
    beatIds.length ? supabase.from("beats").select("id, artwork_path, preview_path, producer_id").in("id", beatIds) : Promise.resolve({ data: [] }),
    kitIds.length ? supabase.from("sound_kits").select("id, artwork_path, preview_path").in("id", kitIds) : Promise.resolve({ data: [] }),
  ]);
  const media = new Map([...(beats ?? []), ...(kits ?? [])].map((m: { id: string; artwork_path: string | null; preview_path: string | null }) => [m.id, m]));

  // Each producer's own licence wording, so "Review License" shows exactly what will be on the contract.
  const beatProducer = new Map((beats ?? []).map((b: { id: string; producer_id?: string }) => [b.id, b.producer_id ?? ""]));
  const producerIds = [...new Set([...beatProducer.values()].filter(Boolean))];
  const termsList = await Promise.all(producerIds.map((id) => supabase.rpc("producer_licence_terms", { p_producer: id })));
  const termsBy = new Map(producerIds.map((id, i) => [id, (termsList[i].data ?? undefined) as ProducerTerms | undefined]));

  const groups = new Map<string, Line[]>();
  for (const i of items) groups.set(i.producer_name, [...(groups.get(i.producer_name) ?? []), i]);
  const checkoutHref = `/checkout${quote.coupon === "applied" ? `?coupon=${encodeURIComponent(coupon)}` : ""}`;

  return (
    <div className="space-y-6">
      <h1 className="h-display pt-2 text-3xl sm:text-4xl">Cart</h1>
      {!items.length ? (
        <EmptyState title="Your cart is empty" href="/feed" cta="Find beats">Pick a beat you love, choose a licence and it lands here.</EmptyState>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-5">
            <BillingSection key={openBilling ? "open" : "closed"} billing={billing as Billing | null} email={profile.email ?? user.email ?? ""} autoOpen={!!openBilling} />

            {[...groups.entries()].map(([producer, lines], gi) => (
              <section key={producer} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-2">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-saffron/90 text-sm font-bold text-ink">{producer.charAt(0).toUpperCase()}</span>
                    <span className="text-lg">{producer}</span>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span>{lines.length} {lines.length === 1 ? "item" : "items"}: {pkr(lines.reduce((s, l) => s + l.price, 0))}</span>
                    {gi === 0 && <CouponToggle current={coupon} status={quote.coupon} />}
                  </div>
                </div>
                {lines.map((r) => {
                  const m = media.get(r.item_id);
                  const src = publicUrl(m?.preview_path ?? null);
                  return (
                    <div key={`${r.kind}-${r.item_id}`} className="flex gap-4 rounded-2xl p-3 transition hover:bg-white/[0.03]">
                      <div className="relative w-24 shrink-0 overflow-hidden rounded-lg">
                        <Artwork path={m?.artwork_path ?? null} title={r.title} />
                        {src && (
                          <div className="absolute inset-0 grid place-items-center bg-black/30">
                            <TrackPlayButton size="sm" track={{ id: r.item_id, title: r.title, producer: r.producer_name, src, kind: r.kind }} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <Link href={r.kind === "kit" ? `/kits/${r.item_id}` : `/beats/${r.item_id}`} className="truncate text-lg font-bold hover:text-saffron">{r.title}</Link>
                          <div className="shrink-0 text-right">
                            {r.discount > 0 && <div className="text-xs text-muted line-through">{pkr(r.list_price)}</div>}
                            <div className="text-lg">{pkr(r.price)}</div>
                          </div>
                        </div>
                        <div className="mt-1 text-sm text-muted">
                          {r.kind === "kit" ? "Sound kit · ROYALTY-FREE (ZIP)" : <>Track · <span className="uppercase">{LICENCES[r.licence_type!].name} ({LICENCES[r.licence_type!].files})</span></>}
                        </div>
                        {!r.available && <div className="mt-1 text-xs text-henna">No longer available — remove it to continue.</div>}
                        <div className="mt-2 flex items-center justify-between">
                          {r.kind === "beat" && r.licence_type ? <ReviewLicence type={r.licence_type} producer={r.producer_name} title={r.title} terms={termsBy.get(beatProducer.get(r.item_id) ?? "")?.[r.licence_type]} /> : <span />}
                          <form action={removeFromCart}>
                            <input type="hidden" name={r.kind === "kit" ? "kit_id" : "beat_id"} value={r.item_id} />
                            <button aria-label={`Remove ${r.title}`} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-white/5 hover:text-henna">
                              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
                            </button>
                          </form>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>

          <aside className="card space-y-5 p-6 lg:sticky lg:top-24">
            <h2 className="text-xl font-bold">Cart Summary</h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Items total</dt><dd>{pkr(quote.subtotal)}</dd></div>
              {quote.discount > 0 && <div className="flex justify-between text-teal"><dt>Discount ({coupon.toUpperCase()})</dt><dd>− {pkr(quote.discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted">Service fee</dt><dd className="text-teal">Free</dd></div>
              <div className="flex justify-between border-t border-white/[0.07] pt-3 text-lg font-bold"><dt>Subtotal ({items.length} {items.length === 1 ? "item" : "items"})</dt><dd>{pkr(quote.total)}</dd></div>
            </dl>
            {blocked ? (
              <span className="btn-primary pointer-events-none w-full rounded-lg py-3.5 text-base opacity-50">Remove unavailable items</span>
            ) : billing ? (
              <Link href={checkoutHref} className="btn-primary w-full rounded-lg py-3.5 text-base">Proceed to Checkout</Link>
            ) : (
              <Link href="/cart?billing=1" scroll={false} className="btn-primary w-full rounded-lg py-3.5 text-base">Add billing info to continue</Link>
            )}
            <p className="text-center text-xs leading-relaxed text-muted">
              By proceeding you agree to our <Link href="/terms#refunds" className="text-saffron underline">Refund Policy</Link>,{" "}
              <Link href="/terms" className="text-saffron underline">Terms</Link> and <Link href="/privacy" className="text-saffron underline">Privacy Policy</Link>.
              Pay in PKR — JazzCash, Easypaisa, Raast or bank transfer.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
