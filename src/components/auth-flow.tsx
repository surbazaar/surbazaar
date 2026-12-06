"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { sendCode, signIn, verifyCode } from "@/app/actions/auth";
import { ActionForm, Submit } from "@/components/forms";
import { LogoMark } from "@/components/logo";
import { Turnstile, TURNSTILE_SITE_KEY } from "@/components/turnstile";
import { createClient } from "@/lib/supabase/client";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthFlow({ next, title, googleEnabled, linkError }: { next: string; title: string; googleEnabled: boolean; linkError?: boolean }) {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [error, setError] = useState<string | null>(linkError ? "That link has expired or was already used. Enter your email to get a new code." : null);
  const [pending, start] = useTransition();
  const [captcha, setCaptcha] = useState("");
  const valid = EMAIL_RE.test(email.trim()) && (!TURNSTILE_SITE_KEY || !!captcha);

  const send = () => {
    if (!valid) return;
    setError(null);
    start(async () => {
      const r = await sendCode(email, next, captcha);
      if (r?.error) setError(r.error);
      else setStep("code");
    });
  };

  const google = async () => {
    setError(null);
    if (!googleEnabled) {
      setError("Google sign-in is being switched on. Please continue with your email for now.");
      return;
    }
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) setError(error.message);
  };

  return (
    <div className="relative -mx-4 -mt-8 flex min-h-[80vh] items-start justify-center overflow-hidden px-4 pt-14 pb-16">
      <div className="glow pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_20%,black,transparent_80%)]" />
      <div className="ajrak pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_50%_50%_at_50%_30%,black,transparent_80%)]" />
      <div className="relative w-full max-w-[420px] animate-rise">
        <LogoMark animated className="mx-auto h-12 w-12 drop-shadow-[0_10px_30px_rgba(255,139,26,0.45)]" />
        <div className="card mt-6 p-7">
          <h1 className="text-center text-2xl font-semibold">{title}</h1>

          {step === "password" ? (
            <ActionForm action={signIn} className="mt-6 space-y-4">
              <input type="hidden" name="next" value={next} />
              <div>
                <label className="mb-1.5 block text-sm font-semibold" htmlFor="pw-email">Email</label>
                <input id="pw-email" name="email" type="email" required defaultValue={email} className="input" autoComplete="email" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold" htmlFor="password">Password</label>
                <input id="password" name="password" type="password" required className="input" autoComplete="current-password" autoFocus />
              </div>
              <input type="hidden" name="cf-turnstile-response" value={captcha} />
              <Turnstile onToken={setCaptcha} />
              <Submit className="btn-primary w-full rounded-xl py-3">Sign in</Submit>
              <div className="flex justify-between text-sm">
                <button type="button" onClick={() => setStep("email")} className="text-muted hover:text-sand">← Use a code instead</button>
                <Link href="/forgot" className="text-muted hover:text-sand">Forgot password?</Link>
              </div>
            </ActionForm>
          ) : (
            <form className="mt-6 space-y-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <label className="block text-sm font-semibold" htmlFor="email">Email</label>
              <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Type your email" className="input py-3" autoComplete="email" autoFocus />
              <Turnstile onToken={setCaptcha} />
              <button type="submit" disabled={!valid || pending} className="btn-primary w-full rounded-xl py-3 disabled:bg-white/[0.06] disabled:text-muted disabled:shadow-none">
                {pending ? "Sending code…" : "Continue"}
              </button>
            </form>
          )}

          {error && <p role="alert" className="mt-3 text-sm text-henna">{error}</p>}

          <div className="my-6 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-white/10" />Or<span className="h-px flex-1 bg-white/10" />
          </div>

          <button type="button" onClick={google} className="relative flex w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] py-3 text-sm font-semibold transition hover:border-white/25 hover:bg-white/[0.08]">
            <span className="absolute left-1.5 grid h-9 w-9 place-items-center rounded-lg bg-white">
              <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
            </span>
            Continue with Google
          </button>

          {step !== "password" && (
            <button type="button" onClick={() => { setError(null); setStep("password"); }} className="mt-3 w-full text-center text-sm text-muted hover:text-sand">
              Have a password? Sign in with password
            </button>
          )}

          <p className="mt-6 text-center text-xs text-muted">
            By creating an account or signing in, you agree to SurBazaar&apos;s{" "}
            <Link href="/terms" className="link">Terms & content rules</Link>.
          </p>
        </div>
      </div>

      {step === "code" && (
        <CodeModal email={email.trim().toLowerCase()} next={next} onClose={() => setStep("email")} onResend={() => sendCode(email, next, captcha)} />
      )}
    </div>
  );
}

export function CodeModal({ email, next, onClose, onResend }: { email: string; next: string; onClose: () => void; onResend: () => Promise<{ error?: string; ok?: string } | null> }) {
  // One real input (handles typing, paste, SMS/email autofill and backspace natively) drawn as 6 boxes.
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(60);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => { ref.current?.focus(); }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = (c: string) => {
    if (c.length < 6 || pending) return;
    setError(null);
    start(async () => {
      const r = await verifyCode(email, c, next);
      if (r?.error) {
        setError(r.error);
        setCode("");
        ref.current?.focus();
      }
    });
  };

  const onChange = (v: string) => {
    const c = v.replace(/\D/g, "").slice(0, 6);
    setCode(c);
    if (c.length === 6) submit(c);
  };

  const active = Math.min(code.length, 5);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="code-title">
      <div className="card w-full max-w-[560px] animate-rise overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-7 py-5">
          <h2 id="code-title" className="text-xl font-semibold">Verification code</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-white/5 hover:text-sand">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className="px-7 py-7">
          <p className="text-sand">Enter the 6-digit code we sent to <b className="text-saffron">{email}</b></p>
          <div className="relative mx-auto mt-7 flex w-fit justify-center gap-2 sm:gap-3">
            {Array.from({ length: 6 }, (_, i) => {
              const isActive = focused && i === active && !pending;
              return (
                <div key={i} aria-hidden data-box
                  className={`grid h-14 w-11 place-items-center rounded-xl border bg-white/[0.05] font-mono text-2xl font-semibold text-sand transition sm:h-16 sm:w-14 ${isActive ? "border-saffron ring-4 ring-saffron/20" : "border-white/10"}`}>
                  {code[i] ?? (isActive ? <span className="h-7 w-px animate-pulse bg-sand" /> : "")}
                </div>
              );
            })}
            <input
              ref={ref}
              value={code}
              onChange={(e) => onChange(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              aria-label="6-digit code"
              className="absolute inset-0 h-full w-full cursor-text text-transparent caret-transparent opacity-0"
            />
          </div>
          {error && <p role="alert" className="mt-4 text-center text-sm text-henna">{error}</p>}
          {info && !error && <p className="mt-4 text-center text-sm text-teal">{info}</p>}
          <p className="mt-6 text-center text-xs text-muted">
            Can&apos;t find it? Check Spam or Promotions. You can also tap the sign-in link in the same email.
          </p>
        </div>
        <div className="flex items-center justify-between border-t border-white/[0.07] px-7 py-4">
          <button
            type="button"
            disabled={wait > 0}
            onClick={async () => {
              setError(null); setInfo(null);
              const r = await onResend();
              if (r?.error) setError(r.error); else { setInfo("New code sent."); setWait(60); }
            }}
            className="text-sm text-muted hover:text-sand disabled:opacity-50 disabled:hover:text-muted"
          >
            {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
          </button>
          <button type="button" disabled={code.length < 6 || pending} onClick={() => submit(code)} className="btn-primary rounded-xl px-6 py-2.5 disabled:opacity-40">
            {pending ? "Checking…" : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
