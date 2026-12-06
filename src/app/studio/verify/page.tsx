import Link from "next/link";
import { requireProducer } from "@/lib/auth";
import { date } from "@/lib/utils";
import { VerifyForm } from "./verify-form";

export const metadata = { title: "Verification" };

export default async function VerifyPage() {
  const { supabase, user } = await requireProducer();
  const [{ data: v }, { data: allow }, { data: strikes }] = await Promise.all([
    supabase.from("seller_verifications").select("status, full_name, cnic, submitted_at, reviewed_at, review_note").eq("user_id", user.id).maybeSingle(),
    supabase.rpc("upload_allowance"),
    supabase.from("producer_strikes").select("reason, created_at").eq("producer_id", user.id).order("created_at", { ascending: false }),
  ]);
  const a = allow as { total: number; free_limit: number; today: number; daily_cap: number; strikes: number } | null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="h-display text-3xl sm:text-4xl">Verification</h1>
        <p className="mt-2 text-muted">
          Verified sellers can upload without limits (20 a day), withdraw earnings, get a ✓ badge and show up higher in search and feeds.
          It keeps scammers and stolen beats out, so buyers trust everyone here more.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Box label="Status" value={v?.status === "approved" ? "Verified ✓" : v?.status === "pending" ? "Under review" : v?.status === "rejected" ? "Needs changes" : "Not verified"} tone={v?.status === "approved" ? "teal" : v?.status === "rejected" ? "henna" : "saffron"} />
        <Box label="Uploads" value={v?.status === "approved" ? `${a?.today ?? 0} / ${a?.daily_cap ?? 20} today` : `${Math.min(a?.total ?? 0, 3)} / 3 free used`} />
        <Box label="Strikes" value={`${a?.strikes ?? 0} / 3`} tone={(a?.strikes ?? 0) > 0 ? "henna" : undefined} />
      </div>

      {v?.status === "approved" ? (
        <div className="card relative overflow-hidden border-teal/40 p-6">
          <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-teal/20 blur-3xl" />
          <p className="relative text-xl font-bold">You&apos;re verified ✓</p>
          <p className="relative mt-1 text-sm text-muted">Verified as <b className="text-sand">{v.full_name}</b> on {date(v.reviewed_at)}. Your payouts go to an account in this name.</p>
          <Link href="/studio/upload" className="btn-primary relative mt-4">Upload a beat</Link>
        </div>
      ) : v?.status === "pending" ? (
        <div className="card border-saffron/40 p-6">
          <p className="text-xl font-bold">We&apos;re checking your documents</p>
          <p className="mt-1 text-sm text-muted">Submitted {date(v.submitted_at)} for <b className="text-sand">{v.full_name}</b> ({v.cnic.slice(0, 5)}-•••••••-{v.cnic.slice(-1)}). This usually takes less than 24 hours. You&apos;ll see the result here.</p>
        </div>
      ) : (
        <>
          {v?.status === "rejected" && (
            <div className="card border-henna/50 p-5 text-sm">
              <b className="text-henna">Your last submission needs changes:</b> {v.review_note}
            </div>
          )}
          <VerifyForm userId={user.id} defaults={{ full_name: v?.full_name ?? "", cnic: v?.cnic ?? "" }} />
        </>
      )}

      {!!strikes?.length && (
        <section className="card p-6">
          <h2 className="text-lg font-bold">Strikes</h2>
          <p className="mt-1 text-sm text-muted">A strike is given when a beat breaks the rules (stolen, uncleared sample, copyright). 3 strikes suspend the account.</p>
          <ul className="mt-4 space-y-2 text-sm">
            {strikes.map((s) => <li key={s.created_at} className="flex justify-between gap-4 rounded-xl bg-white/[0.03] px-4 py-3"><span>{s.reason}</span><span className="shrink-0 text-muted">{date(s.created_at)}</span></li>)}
          </ul>
        </section>
      )}

      <p className="text-xs text-muted">
        Your CNIC photos are stored privately and only seen by the SurBazaar admin team for verification and fraud checks. See our <Link href="/privacy" className="link">privacy policy</Link>.
      </p>
    </div>
  );
}

function Box({ label, value, tone }: { label: string; value: string; tone?: "teal" | "henna" | "saffron" }) {
  const c = tone === "teal" ? "text-teal" : tone === "henna" ? "text-henna" : tone === "saffron" ? "text-saffron" : "";
  return (
    <div className="card p-5">
      <div className="label">{label}</div>
      <div className={`mt-1 text-lg font-bold ${c}`}>{value}</div>
    </div>
  );
}
