"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/forms";
import { LICENCE_ORDER, PRICE_CAPS, type LicenceType } from "@/lib/constants";
import { errMsg, slugify } from "@/lib/utils";

async function me() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/sell");
  return { supabase, user: data.user };
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function applyProducer(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await me();
  if (!fd.get("agree")) return { error: "You must accept the producer agreement." };
  const links = [str(fd, "sample1"), str(fd, "sample2"), str(fd, "sample3")].filter(Boolean);
  if (links.some((s) => !/^https?:\/\//i.test(s))) return { error: "Links must start with http:// or https://" };
  const stage = str(fd, "stage_name");
  if (stage.length < 2) return { error: "Enter your producer name." };
  const slug = slugify(str(fd, "slug") || stage);
  if (slug.length < 2) return { error: "Choose a store link with at least 2 letters." };

  const { data: existing } = await supabase.from("producer_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  const profile = { user_id: user.id, stage_name: stage, slug, city: str(fd, "city") || null, bio: str(fd, "bio") || null, sample_links: links };
  const { error } = existing
    ? await supabase.from("producer_profiles").update(profile).eq("user_id", user.id)
    : await supabase.from("producer_profiles").insert(profile);
  if (error) return { error: errMsg(error) };

  // Payout / identity details are optional now and required before the first payout.
  const cnic = str(fd, "cnic");
  if (cnic && !/^[0-9]{5}-?[0-9]{7}-?[0-9]$/.test(cnic)) return { error: "CNIC must look like 42101-1234567-1." };
  const priv = {
    user_id: user.id,
    legal_name: str(fd, "legal_name") || null,
    cnic: cnic || null,
    phone: str(fd, "phone") || null,
    payout_method: str(fd, "payout_method") || "jazzcash",
    payout_account_title: str(fd, "payout_account_title") || null,
    payout_account: str(fd, "payout_account") || null,
  };
  const { error: e2 } = await supabase.from("producer_private").upsert(priv, { onConflict: "user_id" });
  if (e2) return { error: errMsg(e2) };
  revalidatePath("/", "layout");
  redirect(existing ? "/studio" : "/studio/upload?welcome=1");
}

export async function updateStore(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await me();
  const { error } = await supabase
    .from("producer_profiles")
    .update({ stage_name: str(fd, "stage_name"), city: str(fd, "city") || null, bio: str(fd, "bio") || null })
    .eq("user_id", user.id);
  if (error) return { error: errMsg(error) };
  revalidatePath("/studio");
  return { ok: "Store updated." };
}

export async function updatePayoutSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await me();
  const cnic = str(fd, "cnic");
  if (cnic && !/^[0-9]{5}-?[0-9]{7}-?[0-9]$/.test(cnic)) return { error: "CNIC must look like 42101-1234567-1." };
  const { error } = await supabase
    .from("producer_private")
    .upsert({
      user_id: user.id,
      legal_name: str(fd, "legal_name") || null,
      cnic: cnic || null,
      payout_method: str(fd, "payout_method") || "jazzcash",
      payout_account_title: str(fd, "payout_account_title") || null,
      payout_account: str(fd, "payout_account") || null,
      phone: str(fd, "phone") || null,
    }, { onConflict: "user_id" });
  if (error) return { error: errMsg(error) };
  revalidatePath("/studio/wallet");
  return { ok: "Payout details saved." };
}

export async function requestPayout(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await me();
  const { error } = await supabase.rpc("request_payout", { p_amount: Math.floor(Number(fd.get("amount"))) });
  if (error) return { error: errMsg(error) };
  revalidatePath("/studio/wallet");
  return { ok: "Payout requested. Payouts are sent every Thursday." };
}

export async function updateBeat(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await me();
  const id = str(fd, "beat_id");
  const bpmRaw = String(fd.get("bpm") ?? "").trim();
  const bpm = bpmRaw === "" ? null : Math.round(Number(bpmRaw));
  const { data: files } = await supabase.from("beats").select("has_mp3, has_wav, has_stems, exclusive_free_confirmed_at").eq("id", id).single();
  const aiUse = str(fd, "ai_use");
  if (aiUse === "yes" && !str(fd, "ai_tool")) return { error: "Name the AI tool you used." };
  if (fd.get("lic_exclusive") && !files?.exclusive_free_confirmed_at && !fd.get("exclusive_free")) {
    return { error: "Confirm you haven't sold an exclusive licence for this beat anywhere else." };
  }
  const needs: Record<string, ("has_mp3" | "has_wav")[]> = {
    basic: ["has_mp3"], premium: ["has_mp3", "has_wav"], unlimited: ["has_wav"],
  };
  if (fd.get("lic_exclusive") && !files?.has_wav && !files?.has_mp3) {
    return { error: "The exclusive licence needs an untagged WAV or MP3 on this beat." };
  }
  for (const [t, req] of Object.entries(needs)) {
    if (fd.get(`lic_${t}`) && req.some((k) => !files?.[k])) {
      return { error: `The ${t} licence needs files this beat doesn't have (${req.map((k) => k.slice(4)).join(", ")}).` };
    }
  }
  if (!(LICENCE_ORDER as LicenceType[]).some((t) => t !== "free" && fd.get(`lic_${t}`))) {
    return { error: "Add at least one paid licence (Basic or higher). The free licence can only be offered alongside a paid one." };
  }
  const { error } = await supabase
    .from("beats")
    .update({
      title: str(fd, "title"),
      description: str(fd, "description") || null,
      genre: str(fd, "genre"),
      moods: fd.getAll("moods").map(String),
      instruments: [...fd.getAll("instruments").map(String), ...String(fd.get("instruments_other") ?? "").split(",").map((t) => t.trim()).filter(Boolean)].filter((v, i, a) => a.indexOf(v) === i).slice(0, 20),
      tags: str(fd, "tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 15),
      bpm,
      musical_key: str(fd, "musical_key") || null,
      ai_generated: aiUse === "yes",
      ai_tool: aiUse === "yes" ? str(fd, "ai_tool") : null,
      ...(fd.get("lic_exclusive") && !files?.exclusive_free_confirmed_at && fd.get("exclusive_free")
        ? { exclusive_free_confirmed_at: new Date().toISOString() } : {}),
    })
    .eq("id", id);
  if (error) return { error: errMsg(error) };

  // Switch licences on (paid first) before switching any off, so the beat always keeps a paid licence.
  const order = [...(LICENCE_ORDER as LicenceType[])].sort((a, b) => {
    const rank = (t: LicenceType) => (fd.get(`lic_${t}`) ? (t === "free" ? 1 : 0) : 2);
    return rank(a) - rank(b);
  });
  for (const t of order) {
    const enabled = !!fd.get(`lic_${t}`);
    const price = t === "free" ? 0 : Math.floor(Number(fd.get(`price_${t}`)) || 0);
    if (enabled && t !== "free" && price < 100) return { error: `Set a price for the ${t} licence (at least PKR 100).` };
    const cap = PRICE_CAPS[t as keyof typeof PRICE_CAPS];
    if (enabled && cap && price > cap) return { error: `The ${t} licence can be at most PKR ${cap.toLocaleString()}.` };
    const { error: le } = enabled
      ? await supabase.from("beat_licences").upsert({ beat_id: id, licence_type: t, price_pkr: price, enabled: true }, { onConflict: "beat_id,licence_type" })
      : await supabase.from("beat_licences").update({ enabled: false }).eq("beat_id", id).eq("licence_type", t);
    if (le) return { error: errMsg(le) };
  }
  revalidatePath(`/studio/beats/${id}`);
  revalidatePath("/studio");
  revalidatePath(`/beats/${id}`);
  revalidatePath("/", "layout");
  return { ok: "Saved. Changes are live." };
}

export async function removeBeat(fd: FormData) {
  const { supabase } = await me();
  await supabase.from("beats").update({ status: "removed" }).eq("id", String(fd.get("beat_id")));
  revalidatePath("/studio");
  redirect("/studio");
}

// ---------- Coupons ----------
export async function createCoupon(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await me();
  const code = str(fd, "code").toUpperCase();
  const pct = Math.floor(Number(fd.get("percent_off")));
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return { error: "Code must be 3–20 letters, numbers, - or _." };
  if (!(pct >= 5 && pct <= 90)) return { error: "Discount must be between 5% and 90%." };
  const maxUses = Number(fd.get("max_uses")) || null;
  const expires = str(fd, "expires_at");
  const { error } = await supabase.from("coupons").insert({
    producer_id: user.id, code, percent_off: pct,
    applies_to: str(fd, "applies_to") || "all",
    max_uses: maxUses,
    expires_at: expires ? new Date(`${expires}T23:59:59+05:00`).toISOString() : null,
  });
  if (error) return { error: error.message.includes("duplicate") ? "You already have a code with that name." : errMsg(error) };
  revalidatePath("/studio/coupons");
  return { ok: `Code ${code} created. Share it with your fans!` };
}

export async function toggleCoupon(fd: FormData) {
  const { supabase } = await me();
  await supabase.from("coupons").update({ active: fd.get("active") === "true" }).eq("id", String(fd.get("id")));
  revalidatePath("/studio/coupons");
}

export async function deleteCoupon(fd: FormData) {
  const { supabase } = await me();
  await supabase.from("coupons").delete().eq("id", String(fd.get("id")));
  revalidatePath("/studio/coupons");
}

// ---------- Sound kits ----------
export async function updateKit(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await me();
  const id = str(fd, "kit_id");
  const price = Math.floor(Number(fd.get("price_pkr")) || 0);
  if (price < 0) return { error: "Price can't be negative." };
  const { error } = await supabase.from("sound_kits").update({
    title: str(fd, "title"),
    description: str(fd, "description") || null,
    kit_type: str(fd, "kit_type"),
    genre: str(fd, "genre") || null,
    tags: str(fd, "tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 15),
    price_pkr: price,
  }).eq("id", id);
  if (error) return { error: errMsg(error) };
  revalidatePath(`/studio/kits/${id}`);
  revalidatePath("/studio/kits");
  return { ok: "Saved. Changes are live." };
}

export async function removeKit(fd: FormData) {
  const { supabase } = await me();
  await supabase.from("sound_kits").update({ status: "removed" }).eq("id", String(fd.get("kit_id")));
  revalidatePath("/studio/kits");
  redirect("/studio/kits");
}

// ---------- Profile & plan ----------
export async function updateSocials(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await me();
  const { error } = await supabase.from("producer_profiles").update({
    stage_name: str(fd, "stage_name"),
    city: str(fd, "city") || null,
    bio: str(fd, "bio") || null,
    instagram: null,
    youtube: null,
    soundcloud: null,
  }).eq("user_id", user.id);
  if (error) return { error: errMsg(error) };
  revalidatePath("/studio/profile");
  return { ok: "Profile saved." };
}

// ---------- Licence terms ----------
export async function saveLicenceSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await me();
  const int = (k: string) => Number.parseInt(str(fd, k), 10);
  const row = {
    producer_id: user.id,
    credit_name: str(fd, "credit_name") || null,
    publishing_pct: int("publishing_pct"),
    basic_streams: int("basic_streams"),
    basic_videos: int("basic_videos"),
    basic_paid_shows: fd.get("basic_paid_shows") === "on",
    basic_radio: int("basic_radio"),
    premium_streams: int("premium_streams"),
    premium_videos: int("premium_videos"),
    premium_paid_shows: fd.get("premium_paid_shows") === "on",
    premium_radio: int("premium_radio"),
    updated_at: new Date().toISOString(),
  };
  if (Object.values(row).some((v) => typeof v === "number" && Number.isNaN(v))) return { error: "Please fill every field." };
  if (row.credit_name && (row.credit_name.length < 2 || row.credit_name.length > 40)) return { error: "Credit name must be 2–40 characters." };
  const { error } = await supabase.from("producer_licence_settings").upsert(row);
  if (error) {
    if (error.message.includes("premium_not_below_basic"))
      return { error: "Premium must give at least as much as Basic (streams, videos, radio and paid shows)." };
    return { error: errMsg(error) };
  }
  revalidatePath("/studio/licences");
  revalidatePath("/beats", "layout");
  return { ok: "Licence terms saved. New sales use these terms; earlier sales keep the terms they were bought with." };
}

export async function requestPro(): Promise<void> {
  const { supabase } = await me();
  await supabase.rpc("request_pro_plan");
  revalidatePath("/pricing");
  revalidatePath("/studio");
}
