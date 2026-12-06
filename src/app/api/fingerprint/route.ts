import { NextResponse } from "next/server";
import { checkBeat, sweep } from "@/lib/fingerprint";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Called by the upload form right after a beat is created: checks it for duplicates. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const { beatId } = (await req.json().catch(() => ({}))) as { beatId?: string };
  if (!beatId || !/^[0-9a-f-]{36}$/i.test(beatId)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const { data: beat } = await supabase.from("beats").select("id, producer_id, preview_path").eq("id", beatId).maybeSingle();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.user.id).single();
  if (!beat || (beat.producer_id !== auth.user.id && me?.role !== "admin")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!beat.preview_path) return NextResponse.json({ result: "clear" });

  try {
    const r = await checkBeat(supabase, beat.id, beat.preview_path);
    await sweep(supabase, 1).catch(() => 0);
    return NextResponse.json(r);
  } catch (e) {
    console.error("[fingerprint]", e);
    return NextResponse.json({ result: "pending", error: "Check will run again later" }, { status: 202 });
  }
}

/** Admin-triggered catch-up: fingerprints beats that were missed. */
export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get("key");
  if (!process.env.FINGERPRINT_SECRET || key !== process.env.FINGERPRINT_SECRET) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const supabase = await createClient();
  const done = await sweep(supabase, 5);
  return NextResponse.json({ done });
}
