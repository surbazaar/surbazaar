import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { checkout, removeFromCart } from "@/app/actions/shop";
import { requireUser } from "@/lib/auth";
import { LICENCES, type LicenceType } from "@/lib/constants";
import { EmptyState, PageHeader } from "@/components/page-header";
import { pkr } from "@/lib/utils";

export const metadata = { title: "Cart" };

type Line = {
  kind: "beat" | "kit"; item_id: string; title: string; producer_name: string; licence_type: LicenceType | null;
  list_price: number; discount: number; price: number; available: boolean;
};
type Quote = { items: Line[]; subtotal: number; discount: number; total: number; coupon: "applied" | "invalid" | null };

export default async function CartPage({ searchParams }: { searchParams: Promise<{ coupon?: string }> }) {
  const { coupon = "" } = await searchParams;
  const { supabase, profile } = await requireUser("/cart");
  const { data } = await supabase.rpc("cart_quote", { p_coupon: coupon.trim() || null });
  const quote = (data ?? { items: [], subtotal: 0, discount: 0, total: 0, coupon: null }) as Quote;
  const items = quote.items;
  const blocked = items.some((i) => !i.available);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Checkout" title="Your" accent="cart" sub={items.length ? `${items.length} ${items.length === 1 ? "item" : "items"} · pay in PKR` : undefined} small />
      {!items.length ? (
        <EmptyState title="Your cart is empty" href="/beats" cta="Browse tracks">Find a beat you love, pick a licence and it lands here.</EmptyState>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
          <div className="space-y-4">
          <div className="card divide-y divide-white/[0.06] overflow-hidden">
            {items.map((r) => (
              <div key={`${r.kind}-${r.item_id}`} className="flex items-center gap-4 p-5 transition hover:bg-white/[0.02]">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-[10px] font-bold ring-1 ${r.kind === "kit" ? "bg-teal/15 text-teal ring-teal/30" : "bg-saffron/15 text-saffron ring-saffron/30"}`}>
                  {r.kind === "kit" ? "KIT" : "BEAT"}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={r.kind === "kit" ? `/kits/${r.item_id}` : `/beats/${r.item_id}`} className="font-semibold hover:text-saffron">{r.title}</Link>
                  <div className="text-xs text-muted">
                    {r.producer_name} · {r.kind === "kit" ? "Sound kit (royalty-free)" : `${LICENCES[r.licence_type!].name} (${LICENCES[r.licence_type!].files})`}
                  </div>
                  {!r.available && <div className="text-xs text-henna">No longer available — remove it to continue.</div>}
                </div>
                <div className="text-right">
                  {r.discount > 0 && <div className="text-xs text-muted line-through">{pkr(r.list_price)}</div>}
                  <div className="h-display text-lg">{pkr(r.price)}</div>
                </div>
                <form action={removeFromCart}>
                  <input type="hidden" name={r.kind === "kit" ? "kit_id" : "beat_id"} value={r.item_id} />
                  <button className="text-xs text-muted hover:text-henna">Remove</button>
                </form>
              </div>
            ))}
          </div>

          <form className="flex items-center gap-2">
            <input name="coupon" defaultValue={coupon} placeholder="Discount code" className="input max-w-48 font-mono uppercase" />
            <button className="btn-ghost">Apply</button>
            {quote.coupon === "applied" && <span className="text-sm text-teal">Code applied ✓</span>}
            {quote.coupon === "invalid" && <span className="text-sm text-henna">This code isn&apos;t valid for items in your cart.</span>}
          </form>
          </div>

          <ActionForm action={checkout} className="card relative space-y-5 overflow-hidden border-saffron/25 p-6 lg:sticky lg:top-24">
            <div className="glow pointer-events-none absolute inset-0 opacity-50" />
            <div className="relative space-y-5">
            <h2 className="h-display text-xl">Order summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-muted"><span>Subtotal</span><span>{pkr(quote.subtotal)}</span></div>
              {quote.discount > 0 && (
                <div className="flex justify-between text-teal"><span>Discount ({coupon.toUpperCase()})</span><span>− PKR {quote.discount.toLocaleString("en-PK")}</span></div>
              )}
              <div className="flex items-baseline justify-between border-t border-white/[0.07] pt-3"><span className="font-semibold">Total</span><span className="h-display text-3xl text-saffron">{pkr(quote.total)}</span></div>
            </div>
            <input type="hidden" name="coupon" value={quote.coupon === "applied" ? coupon : ""} />
            <div>
              <label className="label" htmlFor="buyer_name">Licensee name (printed on your licence)</label>
              <input id="buyer_name" name="buyer_name" required defaultValue={profile.display_name} className="input" />
              <p className="mt-1 text-xs text-muted">Use your legal or artist name — this is who holds the rights.</p>
            </div>
            {quote.total > 0 ? (
              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 text-sm text-muted">
                <b className="text-sand">Payment:</b> bank transfer, Raast, JazzCash or Easypaisa. You&apos;ll get the account
                details and your order number on the next page. Downloads unlock as soon as we confirm payment.
              </div>
            ) : (
              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 text-sm text-muted">Everything in your cart is free — downloads unlock right away.</div>
            )}
            <label className="flex items-start gap-2 text-sm text-muted">
              <input type="checkbox" name="agree" required className="mt-1 accent-saffron" />
              <span>I accept the <Link href="/licences" className="link">licence terms</Link> for the items above.</span>
            </label>
            <Submit className={blocked ? "btn-primary pointer-events-none w-full py-3 opacity-50" : "btn-primary w-full py-3 text-base"}>
              {quote.total > 0 ? `Place order · ${pkr(quote.total)}` : "Get my free items"}
            </Submit>
            </div>
          </ActionForm>
        </div>
      )}
    </div>
  );
}
