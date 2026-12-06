import { PageHeader } from "@/components/page-header";
export const metadata = { title: "Terms & content rules" };

export default function TermsPage() {
  return (
    <article className="space-y-8 text-sm leading-relaxed text-muted">
      <PageHeader eyebrow="Legal" title="Terms &" accent="content rules" small />
      <div className="mx-auto max-w-3xl space-y-6">
      <p className="rounded-2xl border border-saffron/40 bg-saffron/[0.06] p-4 text-saffron">
        Draft for the MVP. Have these reviewed by a Pakistani lawyer (copyright and contracts) before public launch.
      </p>
      <section className="card p-6">
        <h2 className="h-display text-lg text-sand">Producer agreement (summary)</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>You confirm you own every beat you upload, and all samples are cleared or royalty-free.</li>
          <li>You grant SurBazaar the right to sell licences for your beats on the terms shown on the licence page.</li>
          <li>You accept liability if a claim of ownership turns out to be false. Repeat offenders are banned.</li>
          <li>You keep 80% of each sale on the free plan (founding producers: 100% for the first 6 months).</li>
          <li>Each sale stays in review for 14 days after the buyer&apos;s payment is confirmed (to cover refunds and copyright claims), then can be withdrawn once your balance reaches PKR 2,000. Payouts run weekly.</li>
        </ul>
      </section>
      <section className="card p-6">
        <h2 className="h-display text-lg text-sand">Content rules</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>No uncleared samples from Bollywood, Coke Studio or other commercial songs. Covers and remixes of copyrighted songs are not allowed.</li>
          <li>&quot;Type beat&quot; tags are allowed, but you may not use an artist&apos;s vocals, use their name in artwork, or imply endorsement.</li>
          <li>AI-generated music must be declared, and is listed only if the tool&apos;s terms grant commercial rights.</li>
          <li>Preview MP3s must carry an audible voice tag. Full-quality files stay private and are delivered only to licensed buyers.</li>
        </ul>
      </section>
      <section className="card p-6">
        <h2 className="h-display text-lg text-sand">Takedowns and disputes</h2>
        <p className="mt-2">
          Use the &quot;Report this beat&quot; link on any beat page. We review reports within 48 hours and may remove a
          beat while we investigate. Uploads go live without pre-approval, so breaking these rules can lead to
          takedowns, suspension and held earnings. Buyers affected by a confirmed claim are refunded.
        </p>
      </section>
      <section id="refunds" className="card scroll-mt-24 p-6">
        <h2 className="h-display text-lg text-sand">Payments and refunds</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Prices are in PKR. Pay by JazzCash, Easypaisa, Raast or bank transfer using your order number as the reference.</li>
          <li>Unpaid orders can be cancelled any time before payment is confirmed.</li>
          <li>Because licences and files are delivered digitally, paid orders are not refundable once files are downloaded — except when a beat is removed after a confirmed copyright claim, or a file is broken and the producer cannot replace it.</li>
          <li>Refunds go back to the account you paid from, usually within 7 working days. A refunded order&apos;s licence stops being valid.</li>
        </ul>
      </section>
      <section className="card p-6">
        <h2 className="h-display text-lg text-sand">Privacy</h2>
        <p className="mt-2">
          We store your name, email and order history. Producer CNIC and payout details are visible only to the
          producer and SurBazaar admins, and are used for verification and payouts.
        </p>
      </section>
      </div>
    </article>
  );
}
