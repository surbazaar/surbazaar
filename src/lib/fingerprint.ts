import { execFile } from "node:child_process";
import { copyFile, chmod, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicUrl } from "@/lib/utils";

const run = promisify(execFile);

/** Bit-level similarity of two Chromaprint raw fingerprints, best over small time shifts (0..1). */
export function similarity(a: number[], b: number[], maxShift = 80, minOverlap = 30) {
  let best = 0;
  for (let s = -maxShift; s <= maxShift; s++) {
    let bits = 0;
    let n = 0;
    for (let i = Math.max(0, s); i < a.length && i - s < b.length; i++) {
      let x = (a[i] ^ b[i - s]) >>> 0;
      x = x - ((x >>> 1) & 0x55555555);
      x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
      bits += (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
      n++;
    }
    if (n >= minOverlap) best = Math.max(best, 1 - bits / (32 * n));
  }
  return best;
}

let binary: Promise<string> | null = null;
/** fpcalc ships in /bin; copy it to /tmp so it is executable on serverless hosts. */
function fpcalcPath() {
  binary ??= (async () => {
    const src = path.join(process.cwd(), "bin", "fpcalc");
    const dst = path.join(tmpdir(), "fpcalc");
    try { await stat(dst); } catch { await copyFile(src, dst); await chmod(dst, 0o755); }
    return dst;
  })();
  return binary;
}

/** Downloads a public preview and returns its raw Chromaprint fingerprint. */
export async function fingerprintPreview(previewPath: string): Promise<number[]> {
  const url = publicUrl(previewPath);
  if (!url) throw new Error("No preview");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Preview download failed (${res.status})`);
  const dir = await mkdtemp(path.join(tmpdir(), "fp-"));
  const file = path.join(dir, "preview.mp3");
  try {
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    const { stdout } = await run(await fpcalcPath(), ["-raw", "-json", "-length", "180", file], { maxBuffer: 8 * 1024 * 1024, timeout: 45_000 });
    const fp = (JSON.parse(stdout) as { fingerprint: number[] }).fingerprint;
    // Postgres int[] is signed 32-bit.
    return fp.map((v) => (v > 0x7fffffff ? v - 0x100000000 : v));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export type CheckResult = { result: "clear" | "similar" | "duplicate"; matchTitle?: string; score?: number };

/** Fingerprints one beat, compares it with the catalogue and records the outcome. */
export async function checkBeat(supabase: SupabaseClient, beatId: string, previewPath: string): Promise<CheckResult> {
  const secret = process.env.FINGERPRINT_SECRET;
  if (!secret) throw new Error("FINGERPRINT_SECRET is not set");
  const fp = await fingerprintPreview(previewPath);
  const { data: cands, error } = await supabase.rpc("fingerprint_candidates", { p_secret: secret, p_beat: beatId });
  if (error) throw new Error(error.message);
  const { data: me } = await supabase.from("beats").select("producer_id").eq("id", beatId).maybeSingle();
  let best: { id: string; title: string; score: number } | null = null;
  for (const c of (cands ?? []) as { id: string; producer_id: string; title: string; fingerprint: number[] }[]) {
    if (me && c.producer_id === me.producer_id) continue;
    const score = similarity(fp, c.fingerprint);
    if (!best || score > best.score) best = { id: c.id, title: c.title, score };
  }
  const flagged = best && best.score >= 0.68 ? best : null;
  const { data: result, error: recErr } = await supabase.rpc("record_fingerprint", {
    p_secret: secret, p_beat: beatId, p_fp: fp, p_match: flagged?.id ?? null, p_score: flagged?.score ?? null,
  });
  if (recErr) throw new Error(recErr.message);
  return { result: result as CheckResult["result"], matchTitle: flagged?.title, score: flagged?.score };
}

/** Catches up on beats that were never fingerprinted (e.g. the browser closed mid-upload). */
export async function sweep(supabase: SupabaseClient, limit = 2) {
  const secret = process.env.FINGERPRINT_SECRET;
  if (!secret) return 0;
  const { data } = await supabase.rpc("fingerprint_queue", { p_secret: secret, p_limit: limit });
  let done = 0;
  for (const row of (data ?? []) as { id: string; preview_path: string }[]) {
    try { await checkBeat(supabase, row.id, row.preview_path); done++; } catch { /* try again next time */ }
  }
  return done;
}
