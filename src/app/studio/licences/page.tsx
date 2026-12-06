import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { saveLicenceSettings } from "@/app/actions/producer";
import { requireProducer } from "@/lib/auth";
import { STREAM_OPTIONS, type ProducerTerms } from "@/lib/licence-terms";
import type { LicenceType } from "@/lib/constants";

export const metadata = { title: "Licence terms" };

const DEFAULTS = {
  credit_name: null as string | null, publishing_pct: 50,
  basic_streams: 100000, basic_videos: 1, basic_paid_shows: false, basic_radio: 0,
  premium_streams: 500000, premium_videos: 2, premium_paid_shows: true, premium_radio: 2,
};

const n = (x: number) => x.toLocaleString("en-US");

export default async function LicenceTermsPage() {
  const { supabase, user, producer } = await requireProducer();
  const [{ data: saved }, { data: terms }] = await Promise.all([
    supabase.from("producer_licence_settings").select("*").eq("producer_id", user.id).maybeSingle(),
    supabase.rpc("producer_licence_terms", { p_producer: user.id }),
  ]);
  const s = { ...DEFAULTS, ...(saved ?? {}) };
  const preview = (terms ?? {}) as ProducerTerms;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="h-display text-3xl sm:text-4xl">Licence terms</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Choose what each lease allows. Every sale gets a contract PDF with these terms, the buyer&apos;s name and a code anyone can verify.
          Changes apply to new sales only — buyers keep the terms they paid for.
        </p>
      </div>

      <ActionForm action={saveLicenceSettings} className="space-y-6">
        <div className="card grid gap-5 p-6 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="credit_name">Credit name</label>
            <input id="credit_name" name="credit_name" maxLength={40} defaultValue={s.credit_name ?? ""} placeholder={producer.stage_name} className="input" />
            <p className="mt-1 text-xs text-muted">Buyers must write &ldquo;Prod. by {s.credit_name || producer.stage_name}&rdquo; on their release.</p>
          </div>
          <div>
            <label className="label" htmlFor="publishing_pct">Your publishing share</label>
            <select id="publishing_pct" name="publishing_pct" defaultValue={s.publishing_pct} className="input">
              {[0, 10, 20, 25, 30, 40, 50].map((p) => <option key={p} value={p}>{p}%{p === 50 ? " (standard)" : p === 0 ? " (none)" : ""}</option>)}
            </select>
            <p className="mt-1 text-xs text-muted">Your writer&apos;s share in songs made with your beat. Maximum 50%.</p>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {(["basic", "premium"] as const).map((t) => (
            <fieldset key={t} className="card space-y-4 p-6">
              <legend className="sr-only">{t}</legend>
              <h2 className="text-xl font-bold">{t === "basic" ? "Basic lease" : "Premium lease"}</h2>
              <div>
                <label className="label" htmlFor={`${t}_streams`}>Stream limit</label>
                <select id={`${t}_streams`} name={`${t}_streams`} defaultValue={s[`${t}_streams`]} className="input">
                  {STREAM_OPTIONS[t].map((v) => <option key={v} value={v}>{n(v)} streams</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor={`${t}_videos`}>Music videos</label>
                <select id={`${t}_videos`} name={`${t}_videos`} defaultValue={s[`${t}_videos`]} className="input">
                  {(t === "basic" ? [0, 1, 2] : [1, 2, 3, 4, 5]).map((v) => <option key={v} value={v}>{v === 0 ? "None" : `${v} monetised`}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor={`${t}_radio`}>Radio stations</label>
                <select id={`${t}_radio`} name={`${t}_radio`} defaultValue={s[`${t}_radio`]} className="input">
                  {(t === "basic" ? [0, 1] : [0, 1, 2, 3, 4, 5]).map((v) => <option key={v} value={v}>{v === 0 ? "No radio" : `${v} station${v > 1 ? "s" : ""}`}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" name={`${t}_paid_shows`} defaultChecked={s[`${t}_paid_shows`]} className="h-4 w-4 accent-saffron" />
                Allow paid live shows
              </label>
            </fieldset>
          ))}
        </div>

        <div className="card p-6 text-sm text-muted">
          <b className="text-sand">Unlimited</b> and <b className="text-sand">Exclusive</b> have no caps, so there is nothing to set.
          Exclusive removes the beat from the store; licences sold before it stay valid.
        </div>
        <Submit className="btn-primary px-8">Save licence terms</Submit>
      </ActionForm>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">What buyers see now</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(["basic", "premium", "unlimited", "exclusive"] as LicenceType[]).map((t) => {
            const p = preview[t];
            if (!p) return null;
            return (
              <div key={t} className="card p-5">
                <div className="font-bold uppercase">{p.name}</div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
                  {p.terms.map((x) => <li key={x}>{x}</li>)}
                </ul>
              </div>
            );
          })}
        </div>
        <Link href="/licences" className="link text-sm">How licences work on SurBazaar →</Link>
      </section>
    </div>
  );
}
