import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { INSTAGRAM } from "@/lib/constants";

export const metadata = { title: "Payments & refunds" };

export default function RefundsPage() {
  return (
    <article className="space-y-8 text-sm leading-relaxed text-muted">
      <PageHeader eyebrow="Help" title="Payments &" accent="refunds" small />
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="card p-6">
          <h2 className="h-display text-lg text-sand">How paying works</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Place your order. You get an order number like <span className="font-mono text-sand">SB-…</span>.</li>
            <li>Send the exact amount by Raast, Easypaisa, JazzCash or bank transfer to the account shown on your order page.</li>
            <li>Enter the transaction ID (and a screenshot if you like) on the order page.</li>
            <li>We check it against our account, usually within a few hours (9am–11pm PKT). Your licence PDF and downloads unlock on the order page and you get a notification.</li>
          </ol>
          <p className="mt-3">Orders that are not paid within 24 hours are cancelled automatically. You can always order again.</p>
        </section>
        <section className="card p-6">
          <h2 className="h-display text-lg text-sand">Refunds</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><b className="text-sand">Paid but order not confirmed:</b> if we can&apos;t match your payment, or the item was no longer available, we refund the full amount to the account it came from within 3 working days.</li>
            <li><b className="text-sand">Paid twice or wrong amount:</b> we refund the extra in full.</li>
            <li><b className="text-sand">Broken or wrong files:</b> tell us within 7 days. We fix the files or refund in full.</li>
            <li><b className="text-sand">Changed your mind:</b> beats are digital and the files are yours as soon as you download them, so we can&apos;t refund a licence once the files have been downloaded.</li>
            <li>When a licence is refunded it stops being valid, and the licence check at <Link href="/verify" className="text-saffron">/verify</Link> shows it as refunded.</li>
          </ul>
        </section>
        <section className="card p-6">
          <h2 className="h-display text-lg text-sand">Contact us</h2>
          <p className="mt-2">Questions about a payment, a licence or your files? DM us on Instagram and include your order number.</p>
          <a href={INSTAGRAM.url} target="_blank" rel="noopener noreferrer" className="btn-primary mt-4 inline-flex">DM @{INSTAGRAM.handle} on Instagram</a>
        </section>
      </div>
    </article>
  );
}
