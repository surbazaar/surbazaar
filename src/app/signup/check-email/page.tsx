import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "Confirm your email" };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <AuthShell eyebrow="Almost there" title="Check your" accent="email">
      <div className="card p-7">
      <p className="text-muted">
        We sent a confirmation link to {email ? <b className="text-sand">{email}</b> : "your inbox"}. Click it to activate
        your account. You&apos;ll land straight on your welcome page.
      </p>
      <div className="mt-6 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-left text-sm text-muted">
        <b className="text-sand">Didn&apos;t get it?</b>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Check your Spam or Promotions folder.</li>
          <li>Wait a minute — it can take a little time.</li>
          <li>Already confirmed? <Link href="/login?next=/welcome" className="link">Sign in here</Link>.</li>
        </ul>
      </div>
      </div>
    </AuthShell>
  );
}
