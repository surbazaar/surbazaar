"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/forms";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

function safeNext(n: FormDataEntryValue | null) {
  const s = typeof n === "string" ? n : "/";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

/** Where to go right after a successful sign-in: onboarding first for brand-new accounts. */
async function afterAuth(next: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    const { data: p } = await supabase.from("profiles").select("onboarded_at").eq("id", data.user.id).maybeSingle();
    if (p && !p.onboarded_at) return `/onboarding${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;
  }
  return next;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Step 1 of "Continue with email": send a 6-digit code (also contains a sign-in link). */
export async function sendCode(email: string, next: string, captchaToken?: string): Promise<ActionResult> {
  email = email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, captchaToken: captchaToken || undefined, emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(safeNext(next))}` },
  });
  if (error) {
    if (/rate limit|security purposes|too many/i.test(error.message)) {
      return { error: "We've sent too many emails just now. Please wait a minute and try again, or use your password." };
    }
    if (/fetch failed|network|timeout/i.test(error.message)) return { error: "Couldn't connect. Check your internet and try again." };
    if (/captcha/i.test(error.message)) return { error: "Please complete the quick security check and try again." };
    return { error: error.message };
  }
  return { ok: "sent" };
}

/** Step 2: check the code from the email. */
export async function verifyCode(email: string, token: string, next: string): Promise<ActionResult> {
  token = token.replace(/\D/g, "");
  if (token.length < 6) return { error: "Enter the full code from your email." };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" });
  if (error) {
    if (/fetch failed|network|timeout/i.test(error.message)) return { error: "Couldn't connect. Check your internet and try again." };
    return { error: /expired|invalid/i.test(error.message) ? "That code is wrong or has expired. Check the latest email or resend." : error.message };
  }
  redirect(await afterAuth(safeNext(next)));
}

export async function signIn(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(fd.get("email") ?? "").trim(),
    password: String(fd.get("password") ?? ""),
    options: { captchaToken: String(fd.get("cf-turnstile-response") ?? "") || undefined },
  });
  if (error) return { error: error.message === "Email not confirmed" ? "Please confirm your email first (check your inbox)." : "Wrong email or password." };
  redirect(await afterAuth(safeNext(fd.get("next"))));
}

export async function signUp(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const name = String(fd.get("name") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (name.length < 2) return { error: "Please enter your name." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  const requested = safeNext(fd.get("next"));
  const next = requested === "/" ? "/onboarding" : requested;
  const { data, error } = await supabase.auth.signUp({
    email: String(fd.get("email") ?? "").trim(),
    password,
    options: {
      data: { display_name: name },
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (/rate limit/i.test(error.message)) {
      return { error: "Too many sign-ups right now — we couldn't send the confirmation email. Please try again in an hour." };
    }
    if (/already registered/i.test(error.message)) return { error: "This email already has an account. Please sign in." };
    return { error: error.message };
  }
  if (data.session) redirect(await afterAuth(requested));
  redirect(`/signup/check-email?email=${encodeURIComponent(String(fd.get("email") ?? "").trim())}`);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function sendReset(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(String(fd.get("email") ?? "").trim(), {
    redirectTo: `${await origin()}/auth/callback?next=/account`,
  });
  if (error) return { error: /rate limit/i.test(error.message) ? "Too many emails sent. Please try again in an hour." : error.message };
  return { ok: "If that email has an account, a reset link is on its way." };
}

export async function updateAccount(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Not signed in" };
  const name = String(fd.get("name") ?? "").trim();
  if (name) {
    const { error } = await supabase.from("profiles").update({ display_name: name }).eq("id", data.user.id);
    if (error) return { error: error.message };
  }
  const password = String(fd.get("password") ?? "");
  if (password) {
    if (password.length < 8) return { error: "Password must be at least 8 characters." };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };
  }
  return { ok: "Saved." };
}
