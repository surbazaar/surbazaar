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
    perks: ["Unlimited beat uploads", "Keep 90% of every sale", "PRO badge on your store and profile", "Priority review of new uploads", "Featured-slot discounts", "Everything in Free"],
  },
];

export default async function PricingPage() {
  const { supabase, user } = await getSession();
  const { data: p } = user
    ? await supabase.from("producer_profiles").select("status, plan, founding, pro_requested_at, commission_rate").eq("user_id", user.id).maybeSingle()
    : { data: null };
  const approved = p?.status === "approved";

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="text-center">
        <h1 className="h-display text-4xl">Seller plans</h1>
        <p className="mt-2 text-muted">Start free. Upgrade when your beats are selling.</p>
        {p?.founding && (
          <p className="mt-3 inline-block rounded-full border border-saffron/50 px-4 py-1 text-sm text-saffron">
            You&apos;re a founding producer — you pay {Number(p.commission_rate) * 100}% commission.
          </p>
        )}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {PLANS.map((plan) => {
          const current = approved && p?.plan === plan.id;
          return (
            <div key={plan.id} className={`card flex flex-col p-7 ${plan.id === "pro" ? "border-saffron/60" : ""}`}>
              <div className="flex items-center justify-between">
                <h2 className="h-display text-3xl">{plan.name}</h2>
                {current && <span className="badge border-teal/60 text-teal">Your plan</span>}
              </div>
              <div className="mt-3"><span className="text-3xl font-semibold text-saffron">{plan.price}</span> <span className="text-muted">{plan.per}</span></div>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {plan.perks.map((x) => <li key={x} className="flex gap-2"><span className="text-saffron">✓</span>{x}</li>)}
              </ul>
              <div className="mt-6">
                {!user ? (
                  <Link href="/signup?next=/sell" className={plan.id === "pro" ? "btn-primary w-full" : "btn-ghost w-full"}>Get started</Link>
                ) : !approved ? (
                  <Link href="/sell" className={plan.id === "pro" ? "btn-primary w-full" : "btn-ghost w-full"}>Apply to sell first</Link>
                ) : plan.id === "pro" && p?.plan !== "pro" ? (
                  p?.pro_requested_at ? (
                    <p className="text-center text-sm text-teal">Request received — we&apos;ll message you with payment details.</p>
                  ) : (
                    <form action={requestPro}><button className="btn-primary w-full">Upgrade to Pro</button></form>
                  )
                ) : null}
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
