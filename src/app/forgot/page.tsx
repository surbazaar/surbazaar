import { AuthShell } from "@/components/auth-shell";
import { ActionForm, Submit } from "@/components/forms";
import { sendReset } from "@/app/actions/auth";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <AuthShell eyebrow="Account help" title="Reset your" accent="password" sub="Enter your email and we'll send you a link to set a new one.">
      <ActionForm action={sendReset} className="card space-y-5 p-7">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required className="input" />
        </div>
        <Submit className="btn-primary w-full">Send reset link</Submit>
      </ActionForm>
    </AuthShell>
  );
}
