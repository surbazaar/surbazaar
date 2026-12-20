"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/forms";
import { errMsg } from "@/lib/utils";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const note = (fd: FormData) => str(fd, "note") || null;

async function run(path: string, fn: (s: Awaited<ReturnType<typeof createClient>>) => PromiseLike<{ error: unknown }>, ok: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await fn(supabase);
  if (error) return { error: errMsg(error) };
  revalidatePath(path);
  // Takedowns, restores and approvals change what the public sees, so refresh every page.
  revalidatePath("/", "layout");
  return { ok };
}

export async function reviewProducer(_: ActionResult, fd: FormData) {
  const approve = fd.get("decision") === "approve";
  return run("/admin/producers", (s) =>
    s.rpc("admin_review_producer", {
      p_user: str(fd, "user_id"), p_approve: approve, p_note: note(fd), p_founding: !!fd.get("founding"),
    }), approve ? "Producer approved." : "Producer rejected.");
}

export async function reviewBeat(_: ActionResult, fd: FormData) {
  if (fd.get("decision") === "strike") return strikeItem(_, fd);
  const approve = fd.get("decision") === "approve";
  return run("/admin/beats", (s) =>
    s.rpc("admin_review_beat", { p_beat: str(fd, "beat_id"), p_approve: approve, p_note: note(fd) }),
    approve ? "Beat restored." : "Beat taken down.");
}

export async function orderAction(_: ActionResult, fd: FormData) {
  const action = str(fd, "action");
  const fn = { paid: "admin_mark_order_paid", cancel: "admin_cancel_order", refund: "admin_refund_order" }[action];
  if (!fn) return { error: "Unknown action" };
  return run("/admin/orders", (s) => s.rpc(fn, { p_order: str(fd, "order_id"), p_note: note(fd) }), `Order updated (${action}).`);
}

export async function processPayout(payoutId: string, paid: boolean, note: string, reference: string, proof: string | null): Promise<ActionResult> {
  return run("/admin/payouts", (s) =>
    s.rpc("admin_process_payout", { p_payout: payoutId, p_paid: paid, p_note: note.trim() || null, p_reference: reference.trim() || null, p_proof: proof }),
    paid ? "Marked as paid. The producer has been notified." : "Payout rejected and returned to their wallet.");
}

export async function reportAction(_: ActionResult, fd: FormData) {
  const status = str(fd, "status");
  const supabase = await createClient();
  if (fd.get("takedown") && str(fd, "beat_id")) {
    const { error } = await supabase.rpc("admin_review_beat", { p_beat: str(fd, "beat_id"), p_approve: false, p_note: "Removed after a report: " + (note(fd) ?? "") });
    if (error) return { error: errMsg(error) };
  }
  return run("/admin/reports", (s) => s.from("reports").update({ status }).eq("id", str(fd, "report_id")), "Report updated.");
}

export async function saveSettings(_: ActionResult, fd: FormData) {
  const fields = ["bank_name", "account_title", "iban", "raast_id", "jazzcash", "easypaisa", "payment_note"];
  const row = Object.fromEntries(fields.map((f) => [f, str(fd, f)]));
  return run("/admin/settings", (s) => s.from("site_settings").update({ ...row, updated_at: new Date().toISOString() }).eq("id", 1), "Settings saved.");
}

export async function setProducerTerms(_: ActionResult, fd: FormData) {
  const rate = Number(fd.get("commission")) / 100;
  const limit = Math.floor(Number(fd.get("beat_limit")));
  if (!(rate >= 0 && rate <= 1) || !(limit > 0)) return { error: "Invalid values" };
  return run("/admin/producers", (s) =>
    s.from("producer_profiles").update({ commission_rate: rate, beat_limit: limit, founding: !!fd.get("founding"), status: str(fd, "status") }).eq("user_id", str(fd, "user_id")),
    "Producer updated.");
}

export async function reviewKit(_: ActionResult, fd: FormData) {
  const approve = fd.get("decision") === "approve";
  return run("/admin/kits", (s) =>
    s.rpc("admin_review_kit", { p_kit: str(fd, "kit_id"), p_approve: approve, p_note: note(fd) }),
    approve ? "Kit restored." : "Kit taken down.");
}

export async function featureBeat(_: ActionResult, fd: FormData) {
  const days = Math.floor(Number(fd.get("days")));
  return run("/admin/beats", (s) => s.rpc("admin_feature_beat", { p_beat: str(fd, "beat_id"), p_days: days }),
    days > 0 ? `Featured for ${days} days.` : "No longer featured.");
}

export async function setPlan(_: ActionResult, fd: FormData) {
  const plan = str(fd, "plan");
  return run("/admin/producers", (s) => s.rpc("admin_set_plan", { p_user: str(fd, "user_id"), p_plan: plan }), `Plan set to ${plan}.`);
}

export async function setVerified(_: ActionResult, fd: FormData) {
  const v = fd.get("verified") === "true";
  return run("/admin/producers", (s) => s.rpc("admin_set_verified", { p_user: str(fd, "user_id"), p_verified: v }),
    v ? "Producer verified." : "Verified badge removed.");
}

export async function reviewVerification(_: ActionResult, fd: FormData) {
  const approve = fd.get("decision") === "approve";
  return run("/admin/verifications", (s) =>
    s.rpc("admin_review_verification", { p_user: str(fd, "user_id"), p_approve: approve, p_note: note(fd) }),
    approve ? "Seller verified." : "Sent back to the seller.");
}

export async function strikeItem(_: ActionResult, fd: FormData) {
  const reason = str(fd, "note");
  if (reason.length < 3) return { error: "Write the reason for the strike (the producer sees it)." };
  const beat = str(fd, "beat_id") || null;
  const kit = str(fd, "kit_id") || null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_strike", { p_beat: beat, p_kit: kit, p_reason: reason });
  if (error) return { error: errMsg(error) };
  revalidatePath("/admin/beats");
  revalidatePath("/admin/kits");
  revalidatePath("/admin/reports");
  revalidatePath("/", "layout");
  return { ok: Number(data) >= 3 ? "Strike 3 — seller suspended and all items removed." : `Taken down. Seller now has ${data} strike(s).` };
}

export async function runFingerprintSweep(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.user?.id ?? "").maybeSingle();
  if (me?.role !== "admin") return { error: "Admins only" };
  const { sweep } = await import("@/lib/fingerprint");
  const done = await sweep(supabase, 5);
  revalidatePath("/admin/beats");
  return { ok: done ? `Checked ${done} upload(s).` : "Nothing waiting to be checked." };
}

export async function runFileSweep(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.user?.id ?? "").maybeSingle();
  if (me?.role !== "admin") return { error: "Admins only" };
  const { fileSweep } = await import("@/lib/file-check");
  const done = await fileSweep(supabase, 4);
  revalidatePath("/admin/beats");
  revalidatePath("/admin/kits");
  return { ok: done ? `Checked files of ${done} upload(s). Press again for more.` : "All files have been checked." };
}
