import { redirectAdmin } from "@/lib/admin-guard";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { applyProducer } from "@/app/actions/producer";
import { requireUser } from "@/lib/auth";
import { Backdrop, Eyebrow, PageHeader } from "@/components/page-header";

export const metadata = { title: "Start selling" };

export default async function SellPage() {
  await redirectAdmin();
  const { supabase, user } = await requireUser("/sell");
  const { data: p } = await supabase.from("producer_profiles").select("*").eq("user_id", user.id).maybeSingle();

  if (p?.status === "approved") {
    return (
      <PageHeader eyebrow="Seller" title="You're selling on" accent="SurBazaar" sub="Upload beats and kits, set prices and track sales in your studio.">
        <Link href="/studio/upload" className="btn-primary">Upload a beat</Link>
        <Link href="/studio" className="btn-ghost">Open studio</Link>
      </PageHeader>
    );
  }

  if (p && p.status !== "approved") {
    return (
      <PageHeader eyebrow="Seller" title="Selling is paused on your account"
        sub={<>{p.review_note ?? "Your seller account was suspended after a review."} Message us if you think this is a mistake.</>} />
    );
  }

  return (
    <div className="space-y-8">
      <div className="relative -mx-4 -mt-8 overflow-hidden px-4 pt-14 pb-6">
        <Backdrop strong />
        <div className="relative mx-auto max-w-3xl animate-rise">
          <Eyebrow>For producers</Eyebrow>
          <h1 className="h-display mt-4 text-4xl leading-[1.05] sm:text-6xl">Start selling <span className="text-gradient">in a minute.</span></h1>
          <p className="mt-4 text-lg text-muted">No approval needed. Pick a name, accept the producer agreement and upload your first beat.</p>
          <ul className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            {["Keep 80% of every sale (90% on Pro)", "Paid in PKR to JazzCash, Easypaisa or bank", "Licence PDFs and secure delivery on every sale", "Free plan: up to 20 beats, unlimited kits"].map((t) => (
              <li key={t} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-saffron/15 text-saffron"><svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3"><path d="m5 12 5 5L20 7" /></svg></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mx-auto max-w-3xl space-y-6">

      <ActionForm action={applyProducer} className="card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="stage_name" label="Producer name" required />
          <Field name="slug" label="Store link: …/p/" placeholder="your-name" />
          <Field name="city" label="City" />
        </div>
        <div>
          <label className="label" htmlFor="bio">Bio (optional)</label>
          <textarea id="bio" name="bio" rows={3} maxLength={1000} className="input" />
        </div>
        <div className="space-y-2">
          <span className="label">Your music elsewhere (optional)</span>
          {[0, 1, 2].map((i) => (
            <input key={i} name={`sample${i + 1}`} type="url" placeholder="https://soundcloud.com/… or YouTube / Instagram" className="input" />
          ))}
        </div>

        <details className="rounded-xl border border-white/[0.07] p-4">
          <summary className="cursor-pointer text-sm font-semibold">Payout details <span className="font-normal text-muted">— optional now, needed before your first withdrawal</span></summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field name="legal_name" label="Full name (as on CNIC)" />
            <Field name="cnic" label="CNIC number" placeholder="42101-1234567-1" />
            <Field name="phone" label="Mobile number" placeholder="03xx-xxxxxxx" />
            <div>
              <label className="label" htmlFor="payout_method">Payout method</label>
              <select id="payout_method" name="payout_method" className="input">
                <option value="jazzcash">JazzCash</option>
                <option value="easypaisa">Easypaisa</option>
                <option value="bank">Bank account (IBAN)</option>
              </select>
            </div>
            <Field name="payout_account_title" label="Account title" />
            <Field name="payout_account" label="Wallet number / IBAN" />
          </div>
        </details>

        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" name="agree" required className="mt-1 accent-saffron" />
          <span>
            I accept the <Link href="/terms" className="link">producer agreement</Link>: everything I upload is my
            original work, all samples are cleared, and my account can be suspended and earnings held if that isn&apos;t true.
          </span>
        </label>
        <Submit className="btn-primary px-8 py-3 text-base">Start selling</Submit>
      </ActionForm>
      </div>
    </div>
  );
}

function Field({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} {...rest} className="input" />
    </div>
  );
}
