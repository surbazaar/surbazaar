import { PageHeader } from "@/components/page-header";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <article className="space-y-8 text-sm leading-relaxed text-muted">
      <PageHeader eyebrow="Legal" title="Privacy" accent="policy" small />
      <div className="mx-auto max-w-3xl space-y-6">
        <p className="rounded-2xl border border-saffron/40 bg-saffron/[0.06] p-4 text-saffron">
          Draft for the MVP. Have this reviewed by a Pakistani lawyer before public launch.
        </p>
        <section className="card p-6">
          <h2 className="h-display text-lg text-sand">What we collect</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Your name and email address, from the sign-up form or from Google if you continue with Google.</li>
            <li>Your taste preferences (genres, tags and producers you follow), likes, plays, messages and orders.</li>
            <li>For producers: stage name, city, bio, uploaded audio and artwork, and payout details (CNIC, phone, bank or wallet).</li>
            <li>Usage data from Google Analytics: pages you visit, your device and browser, and your approximate city or country. It uses cookies and doesn&apos;t include your name, email or payment details.</li>
          </ul>
        </section>
        <section className="card p-6">
          <h2 className="h-display text-lg text-sand">How we use it</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>To run your account, deliver files and licence PDFs, and personalise your feed.</li>
            <li>To process manual payments and pay producers.</li>
            <li>To prevent fraud and handle copyright reports.</li>
          </ul>
          <p className="mt-2">We do not sell your personal data. We only receive your name, email and profile picture from Google, and only use them to sign you in.</p>
        </section>
        <section className="card p-6">
          <h2 className="h-display text-lg text-sand">Who can see it</h2>
          <p className="mt-2">
            Your public profile and what producers publish are visible to everyone. CNIC and payout details are visible
            only to the producer and SurBazaar admins. Data is stored with our hosting providers (Supabase and Vercel).
          </p>
        </section>
        <section className="card p-6">
          <h2 className="h-display text-lg text-sand">Your choices</h2>
          <p className="mt-2">
            You can update your name and preferences in your account at any time. To delete your account and data, email
            surbazaar27@gmail.com from the address you signed up with.
          </p>
        </section>
      </div>
    </article>
  );
}
