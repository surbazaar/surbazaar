import { NextResponse } from "next/server";
import { checkFiles } from "@/lib/file-check";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Checks the files buyers get for one beat or kit. Called after upload or file replacement. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const { kind, id } = (await req.json().catch(() => ({}))) as { kind?: string; id?: string };
  if ((kind !== "beat" && kind !== "kit") || !id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const { data: row } = await supabase.from(kind === "beat" ? "beats" : "sound_kits").select("producer_id").eq("id", id).maybeSingle();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.user.id).single();
  if (!row || (row.producer_id !== auth.user.id && me?.role !== "admin")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json(await checkFiles(supabase, kind, id));
  } catch (e) {
    console.error("[files-check]", e);
    return NextResponse.json({ error: "Check will run again later" }, { status: 202 });
  }
}
