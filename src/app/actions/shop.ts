"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/forms";
import { FILE_PROBLEMS } from "@/lib/constants";
import { errMsg } from "@/lib/utils";

async function userOrLogin(next: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, user: data.user };
}

export async function addToCart(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const beatId = String(fd.get("beat_id"));
  const licence = String(fd.get("licence") ?? "");
  const { supabase, user } = await userOrLogin(`/beats/${beatId}`);
  if (!licence || licence === "free") return { error: "Choose a paid licence." };
  const { error } = await supabase
    .from("cart_items")
    .upsert({ user_id: user.id, beat_id: beatId, licence_type: licence }, { onConflict: "user_id,beat_id" });
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  redirect("/cart");
}

/** Licence card "Add to cart" / "Buy now". Buy now goes straight to the cart. */
export async function addLicenceToCart(beatId: string, licence: string, buyNow: boolean): Promise<ActionResult> {
  const { supabase, user } = await userOrLogin(`/beats/${beatId}`);
  if (!licence || licence === "free") return { error: "Choose a paid licence." };
  const { data: b } = await supabase.from("beats").select("producer_id").eq("id", beatId).maybeSingle();
  if (b?.producer_id === user.id) return { error: "This is your own beat." };
  const { error } = await supabase
    .from("cart_items")
    .upsert({ user_id: user.id, beat_id: beatId, licence_type: licence }, { onConflict: "user_id,beat_id" });
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  if (buyNow) redirect("/cart");
  return { ok: "added" };
}

/** Saves the billing details used on licences and receipts. */
export async function saveBilling(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await userOrLogin("/cart");
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const type = s("account_type") === "business" ? "business" : "individual";
  const row = {
    user_id: user.id,
    account_type: type,
    first_name: s("first_name"),
    last_name: s("last_name"),
    business_name: type === "business" ? s("business_name") : null,
    phone: s("phone"),
    street: s("street"),
    unit: s("unit") || null,
    city: s("city"),
    province: s("province"),
    country: s("country") || "Pakistan",
    postal_code: s("postal_code") || null,
    updated_at: new Date().toISOString(),
  };
  if (!row.first_name) return { error: "Enter your first name." };
  if (type === "business" && !row.business_name) return { error: "Enter your business name." };
  if (!/^[0-9+ ()-]{7,20}$/.test(row.phone)) return { error: "Enter a valid phone number, e.g. 0300 1234567." };
  if (row.street.length < 2) return { error: "Enter your street address." };
  if (row.city.length < 2) return { error: "Enter your city." };
  if (row.province.length < 2) return { error: "Choose your province." };
  const { error } = await supabase.from("buyer_billing").upsert(row, { onConflict: "user_id" });
  if (error) return { error: errMsg(error) };
  revalidatePath("/cart");
  revalidatePath("/checkout");
  return { ok: "saved" };
}

/** Checkout: creates the order with the chosen payment method and the saved billing details. */
export async function placeOrder(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await userOrLogin("/checkout");
  if (!fd.get("adult") || !fd.get("agree")) return { error: "Please tick both boxes to continue." };
  const method = String(fd.get("method") ?? "");
  const coupon = String(fd.get("coupon") ?? "").trim();
  const { data, error } = await supabase.rpc("checkout_cart", { p_coupon: coupon || null, p_method: method });
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  redirect(`/orders/${data}?placed=1`);
}

export async function postComment(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const beatId = String(fd.get("beat_id"));
  const { supabase, user } = await userOrLogin(`/beats/${beatId}`);
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return { error: "Write something first." };
  if (body.length > 1000) return { error: "Keep it under 1,000 characters." };
  const parent = String(fd.get("parent_id") ?? "") || null;
  const { error } = await supabase.from("comments").insert({ beat_id: beatId, user_id: user.id, body, parent_id: parent });
  if (error) return { error: errMsg(error) };
  revalidatePath(`/beats/${beatId}`);
  return { ok: "posted" };
}

export async function deleteComment(fd: FormData) {
  const supabase = await createClient();
  const id = String(fd.get("id"));
  await supabase.from("comments").delete().eq("id", id);
  revalidatePath(`/beats/${String(fd.get("beat_id"))}`);
}

export async function removeFromCart(fd: FormData) {
  const supabase = await createClient();
  const kit = fd.get("kit_id");
  if (kit) await supabase.from("cart_kits").delete().eq("kit_id", String(kit));
  else await supabase.from("cart_items").delete().eq("beat_id", String(fd.get("beat_id")));
  revalidatePath("/", "layout");
}

export async function addKitToCart(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const kitId = String(fd.get("kit_id"));
  const { supabase, user } = await userOrLogin(`/kits/${kitId}`);
  const { error } = await supabase.from("cart_kits").upsert({ user_id: user.id, kit_id: kitId }, { onConflict: "user_id,kit_id" });
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  redirect("/cart");
}

export async function checkout(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await userOrLogin("/cart");
  if (!fd.get("agree")) return { error: "Please accept the licence terms." };
  const coupon = String(fd.get("coupon") ?? "").trim();
  const { data, error } = await supabase.rpc("create_order_from_cart", {
    p_buyer_name: String(fd.get("buyer_name") ?? ""),
    p_coupon: coupon || null,
  });
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  redirect(`/orders/${data}`);
}

export async function claimFree(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const beatId = String(fd.get("beat_id"));
  const { supabase } = await userOrLogin(`/beats/${beatId}`);
  if (!fd.get("agree")) return { error: "Please accept the free licence terms." };
  const { data, error } = await supabase.rpc("claim_free_licence", {
    p_beat: beatId,
    p_buyer_name: String(fd.get("buyer_name") ?? ""),
  });
  if (error) return { error: errMsg(error) };
  redirect(`/orders/${data}`);
}

export async function submitReference(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const orderId = String(fd.get("order_id"));
  const ref = String(fd.get("reference") ?? "").trim();
  if (ref.length < 4) return { error: "Enter the transaction ID / reference from your bank or wallet." };
  const { error } = await supabase.rpc("submit_payment_reference", { p_order: orderId, p_reference: ref });
  if (error) return { error: errMsg(error) };
  revalidatePath(`/orders/${orderId}`);
  return { ok: "Thanks! We'll confirm your payment shortly, usually within a few hours." };
}

export async function submitPayment(orderId: string, reference: string, proof: string | null): Promise<{ ok?: string; error?: string }> {
  const supabase = await createClient();
  const ref = reference.trim();
  if (ref.length < 4) return { error: "Enter the transaction ID (TID) from your payment receipt." };
  const { error } = await supabase.rpc("submit_payment_reference", { p_order: orderId, p_reference: ref, p_proof: proof });
  if (error) return { error: errMsg(error) };
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/admin/orders");
  return { ok: "Thanks! We're checking your payment — usually within a few hours. Your downloads unlock here as soon as it's confirmed." };
}

export async function reportFileProblem(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const item = String(fd.get("item_id") ?? "");
  const problem = String(fd.get("problem") ?? "");
  const details = String(fd.get("details") ?? "").trim();
  if (!FILE_PROBLEMS.some((p) => p.value === problem)) return { error: "Choose what's wrong." };
  const label = FILE_PROBLEMS.find((p) => p.value === problem)!.label;
  const { error } = await supabase.rpc("report_file_problem", { p_item: item, p_problem: label, p_details: details.slice(0, 1500) });
  if (error) return { error: errMsg(error) };
  return { ok: "Thanks — we'll look at it within 48 hours. If the files are wrong and can't be fixed, you get a full refund." };
}

export async function cancelOrder(fd: FormData) {
  const supabase = await createClient();
  const orderId = String(fd.get("order_id"));
  await supabase.rpc("cancel_my_order", { p_order: orderId });
  revalidatePath(`/orders/${orderId}`);
}

export async function reportBeat(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const email = String(fd.get("email") ?? "").trim() || data.user?.email || null;
  const { error } = await supabase.from("reports").insert({
    beat_id: String(fd.get("beat_id")),
    reporter_id: data.user?.id ?? null,
    reporter_email: email,
    reason: String(fd.get("reason")),
    details: String(fd.get("details") ?? "").slice(0, 2000),
  });
  if (error) return { error: errMsg(error) };
  return { ok: "Report received. Our team reviews every report within 48 hours." };
}
