import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { applyProducer } from "@/app/actions/producer";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Start selling" };

export default async function SellPage() {
  const { supabase, user } = await requireUser("/sell");
  const { data: p } = await supabase.from("producer_profiles").select("*").eq("user_id", user.id).maybeSingle();

  if (p?.status === "approved") {
    return (
      <div className="mx-auto max-w-xl space-y-4 text-center">
        <h1 className="h-display text-4xl">You&apos;re selling on SurBazaar</h1>
        <p className="text-muted">Upload beats and kits, set prices and track sales in your studio.</p>
        <div className="flex justify-center gap-2">
          <Link href="/studio/upload" className="btn-primary">Upload a beat</Link>
          <Link href="/studio" className="btn-ghost">Open studio</Link>
        </div>
      </div>
    );
  }

  if (p && p.status !== "approved") {
    return (
      <div className="mx-auto max-w-xl space-y-3 text-center">
        <h1 className="h-display text-4xl">Selling is paused on your account</h1>
        <p className="text-muted">{p.review_note ?? "Your seller account was suspended after a review."} Message us if you think this is a mistake.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="h-display text-4xl">Start selling in a minute</h1>
        <p className="mt-2 text-muted">No approval needed. Pick a name, accept the producer agreement and upload your first beat.</p>
        <ul className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-2">
          <li>✓ Keep 80% of every sale (90% on Pro)</li>
          <li>✓ Paid in PKR to JazzCash, Easypaisa or bank</li>
          <li>✓ Licence PDFs and secure delivery on every sale</li>
          <li>✓ Free plan: up to 20 beats, unlimited kits</li>
        </ul>
      </div>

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

        <details className="rounded-xl border border-line p-4">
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
        <Submit>Start selling</Submit>
      </ActionForm>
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
