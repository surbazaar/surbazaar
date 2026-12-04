import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BEAT_SELECT, KIT_SELECT } from "@/components/beat-card";

// Temporary: runs every joined query shape the app uses and reports only error messages (no data).
export async function GET() {
  const sb = await createClient();
  const checks: Record<string, PromiseLike<{ error: { message: string } | null }>> = {
    beats_list: sb.from("beats").select(BEAT_SELECT).limit(1),
    kits_list: sb.from("sound_kits").select(KIT_SELECT).limit(1),
    beat_page: sb.from("beats").select("*, producer:producer_profiles!beats_producer_id_fkey(user_id, stage_name, slug, city, founding), beat_licences(licence_type, price_pkr, enabled)").limit(1),
    kit_page: sb.from("sound_kits").select("*, producer:producer_profiles!sound_kits_producer_id_fkey(user_id, stage_name, slug, city)").limit(1),
    admin_producers: sb.from("producer_profiles").select("*, private:producer_private(*), profile:profiles!producer_profiles_user_id_fkey(email)").limit(1),
    admin_payouts: sb.from("payouts").select("*, producer:producer_profiles!payouts_producer_id_fkey(stage_name, private:producer_private(legal_name, phone))").limit(1),
    admin_reports: sb.from("reports").select("*, beat:beats(id, title, status, producer:producer_profiles!beats_producer_id_fkey(stage_name))").limit(1),
    order_page: sb.from("orders").select("*, order_items(id, beat_id, kit_id, beat_title, licence_type, beat:beats(has_mp3, has_wav, has_stems, preview_path), kit:sound_kits(has_file))").limit(1),
    sales: sb.from("order_items").select("id, order:orders!inner(order_number, status)").limit(1),
    cart: sb.from("cart_items").select("beat_id, beat:beats(title, producer:producer_profiles!beats_producer_id_fkey(stage_name))").limit(1),
    musicians: sb.rpc("musicians", { p_limit: 1 }),
  };
  const out: Record<string, string> = {};
  await Promise.all(Object.entries(checks).map(async ([k, q]) => {
    const { error } = await q;
    out[k] = error ? `ERROR: ${error.message}` : "ok";
  }));
  return NextResponse.json(out);
}
