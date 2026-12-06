import { Backdrop, Eyebrow } from "@/components/page-header";
import Link from "next/link";
import { requestPro } from "@/app/actions/producer";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Seller plans" };

const PLANS = [
  {
    id: "free", name: "Free", price: "PKR 0", per: "forever",
    perks: ["Upload up to 20 beats", "Unlimited sound kits", "Keep 80% of every sale", "Licence PDFs & secure downloads", "Discount codes & analytics", "Weekly PKR payouts"],
  },
  {
    id: "pro", name: "Pro", price: "PKR 1,500", per: "per month",
    perks: ["Unlimited beat uploads", "Keep 90% of every sale", "PRO badge on your store and profile", "Verified badge eligibility", "Featured-slot discounts", "Everything in Free"],
  },
];

export default async function PricingPage() {
  const { supabase, user } = await getSession();
  const { data: p } = user
    ? await supabase.from("producer_profiles").select("status, plan, founding, pro_requested_at, commission_rate").eq("user_id", user.id).maybeSingle()
    : { data: null };
  const approved = p?.status === "approved";

  return (
    <div className="space-y-10">
      <div className="relative -mx-4 -mt-8 overflow-hidden px-4 pt-16 pb-6 text-center">
        <Backdrop strong />
        <div className="relative animate-rise">
        <Eyebrow>Seller plans</Eyebrow>
        <h1 className="h-display mt-4 text-4xl sm:text-6xl">Sell more. <span className="text-gradient">Keep more.</span></h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-muted">Start free. Upgrade when your beats are selling.</p>
        {p?.founding && (
          <p className="mt-3 inline-block rounded-full border border-saffron/50 px-4 py-1 text-sm text-saffron">
            You&apos;re a founding producer — you pay {Number(p.commission_rate) * 100}% commission.
          </p>
        )}
        </div>
      </div>
      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
        {PLANS.map((plan) => {
          const current = approved && p?.plan === plan.id;
          return (
            <div key={plan.id} className={`card card-hover relative flex flex-col overflow-hidden p-8 ${plan.id === "pro" ? "border-saffron/60 shadow-[0_30px_80px_-30px_rgb(255_139_26/0.5)]" : ""}`}>
              {plan.id === "pro" && <div className="glow pointer-events-none absolute inset-0 opacity-70" />}
              {plan.id === "pro" && <span className="absolute top-5 right-5 rounded-full bg-saffron px-3 py-1 text-[11px] font-bold text-ink">MOST POPULAR</span>}
              <div className="relative flex flex-1 flex-col">
              <div className="flex items-center justify-between">
                <h2 className="h-display text-3xl">{plan.name}</h2>
                {current && <span className="badge border-teal/60 text-teal">Your plan</span>}
              </div>
              <div className="mt-4"><span className="h-display text-4xl text-saffron">{plan.price}</span> <span className="text-muted">{plan.per}</span></div>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {plan.perks.map((x) => <li key={x} className="flex items-center gap-3"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-saffron/15 text-saffron"><svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="m5 12 5 5L20 7" /></svg></span>{x}</li>)}
              </ul>
              <div className="mt-6">
                {!user ? (
                  <Link href="/signup?next=/sell" className={plan.id === "pro" ? "btn-primary w-full" : "btn-ghost w-full"}>Get started</Link>
                ) : !approved ? (
                  <Link href="/sell" className={plan.id === "pro" ? "btn-primary w-full" : "btn-ghost w-full"}>Start selling first</Link>
                ) : plan.id === "pro" && p?.plan !== "pro" ? (
                  p?.pro_requested_at ? (
                    <p className="text-center text-sm text-teal">Request received — we&apos;ll message you with payment details.</p>
                  ) : (
                    <form action={requestPro}><button className="btn-primary w-full">Upgrade to Pro</button></form>
                  )
                ) : null}
              </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-center text-xs text-muted">
        Pro is billed manually by bank transfer or wallet for now. Commission is taken only when you make a sale.
      </p>
    </div>
  );
}
