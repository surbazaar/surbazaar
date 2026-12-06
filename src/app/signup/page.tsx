import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ActionForm, Submit } from "@/components/forms";
import { signUp } from "@/app/actions/auth";

export const metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/" } = await searchParams;
  return (
    <AuthShell eyebrow="Join free" title="Your sound starts" accent="here." sub="One account to buy licences — and to sell your own beats whenever you want.">
      <ActionForm action={signUp} className="card space-y-5 p-7">
        <input type="hidden" name="next" value={next} />
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" required className="input" autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required className="input" autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password (8+ characters)</label>
          <input id="password" name="password" type="password" required minLength={8} className="input" autoComplete="new-password" />
        </div>
        <p className="text-xs text-muted">
          By joining you accept our <Link href="/terms" className="link">terms and content rules</Link>.
        </p>
        <Submit className="btn-primary w-full">Create account</Submit>
      </ActionForm>
      <p className="mt-4 text-sm text-muted">
        Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="link">Sign in</Link>
      </p>
    </AuthShell>
  );
}
