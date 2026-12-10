import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import { similarity } from "@/lib/fingerprint";
import { fpcalcPath } from "@/lib/fpcalc";
import { publicUrl } from "@/lib/utils";

const run = promisify(execFile);

export type FileCheck = {
  ok: boolean; // false = buyers must not get this file
  issues: string[]; // why it failed (shown to the producer)
  warnings: string[]; // worth a look, does not block
  info: Record<string, string | number | boolean | null>;
};
export type FileChecks = Record<string, FileCheck>;

const MB = 1024 * 1024;
const FP_SECONDS = 120;

// ---------- byte helpers ----------

async function fetchRange(url: string, start: number, end: number): Promise<{ buf: Buffer; total: number }> {
  const res = await fetch(url, { headers: { range: `bytes=${start}-${end}` } });
  if (res.status === 404 || res.status === 400) throw new Error("missing");
  if (!res.ok && res.status !== 206) throw new Error(`download failed (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const cr = res.headers.get("content-range");
  const total = cr ? Number(cr.split("/")[1]) : Number(res.headers.get("content-length") ?? buf.length);
  // Server ignored the range and sent everything: cut to what we asked for.
  return { buf: res.status === 200 ? buf.subarray(start, end + 1) : buf, total };
}

async function fingerprintBuffer(buf: Buffer, ext: string): Promise<{ fp: number[]; duration: number }> {
  const dir = await mkdtemp(path.join(tmpdir(), "fc-"));
  const file = path.join(dir, `a.${ext}`);
  try {
    await writeFile(file, buf);
    const { stdout } = await run(await fpcalcPath(), ["-raw", "-json", "-length", String(FP_SECONDS), file], {
      maxBuffer: 8 * MB, timeout: 60_000,
    });
    const j = JSON.parse(stdout) as { fingerprint: number[]; duration: number };
    return { fp: j.fingerprint, duration: j.duration };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// ---------- MP3 ----------

const MP3_BITRATES: Record<string, number[]> = {
  "1": [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], // MPEG-1 layer III
  "2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], // MPEG-2/2.5 layer III
};
const MP3_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

type Mp3Frame = { at: number; size: number; bitrate: number; rate: number; mpeg1: boolean; channels: number };
function mp3Frame(b: Buffer, i: number): Mp3Frame | null {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const ver = (b[i + 1] >> 3) & 3; // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
  const layer = (b[i + 1] >> 1) & 3; // 1 = layer III
  const bi = b[i + 2] >> 4;
  const si = (b[i + 2] >> 2) & 3;
  if (ver === 1 || layer !== 1 || bi === 0 || bi === 15 || si === 3) return null;
  const mpeg1 = ver === 3;
  const bitrate = MP3_BITRATES[mpeg1 ? "1" : "2"][bi];
  const rate = MP3_RATES[ver][si];
  const pad = (b[i + 2] >> 1) & 1;
  const size = Math.floor(((mpeg1 ? 144 : 72) * bitrate * 1000) / rate) + pad;
  return { at: i, size, bitrate, rate, mpeg1, channels: (b[i + 3] >> 6) === 3 ? 1 : 2 };
}

function parseMp3(b: Buffer, total: number) {
  let start = 0;
  if (b.subarray(0, 3).toString("latin1") === "ID3") {
    start = 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f));
  }
  // First frame that is followed by two more valid frames (avoids false syncs).
  for (let i = start; i < Math.min(b.length - 4, start + 256 * 1024); i++) {
    const f = mp3Frame(b, i);
    if (!f) continue;
    const g = mp3Frame(b, i + f.size);
    const h = g && mp3Frame(b, i + f.size + g.size);
    if (!g || !h) continue;
    // Xing/Info header (VBR) sits inside the first frame.
    const sideInfo = f.mpeg1 ? (f.channels === 1 ? 17 : 32) : (f.channels === 1 ? 9 : 17);
    const tag = b.subarray(i + 4 + sideInfo, i + 8 + sideInfo).toString("latin1");
    let duration: number;
    let bitrate = f.bitrate;
    let vbr = false;
    if ((tag === "Xing" || tag === "Info") && b.readUInt32BE(i + 8 + sideInfo) & 1) {
      const frames = b.readUInt32BE(i + 12 + sideInfo);
      duration = (frames * (f.mpeg1 ? 1152 : 576)) / f.rate;
      if (tag === "Xing" && duration > 0) { vbr = true; bitrate = Math.round(((total - i) * 8) / duration / 1000); }
    } else {
      // CBR, or VBR without a header: estimate from the frames we have.
      let n = 0, sum = 0;
      for (let j = i; j < b.length - 4 && n < 400;) { const x = mp3Frame(b, j); if (!x) break; sum += x.bitrate; n++; j += x.size; }
      bitrate = Math.round(sum / Math.max(n, 1));
      duration = ((total - i) * 8) / (bitrate * 1000);
    }
    return { audioStart: i, bitrate, rate: f.rate, channels: f.channels, duration, vbr };
  }
  return null;
}

// ---------- WAV ----------

type WavInfo = { format: number; channels: number; rate: number; bits: number; blockAlign: number; byteRate: number; dataOffset: number; dataSize: number };
function parseWav(b: Buffer, total: number): WavInfo | null {
  if (b.length < 12 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") return null;
  let p = 12;
  let fmt: Omit<WavInfo, "dataOffset" | "dataSize"> | null = null;
  while (p + 8 <= b.length) {
    const id = b.toString("latin1", p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === "fmt " && p + 24 <= b.length) {
      let format = b.readUInt16LE(p + 8);
      if (format === 0xfffe && p + 34 <= b.length) format = b.readUInt16LE(p + 32); // extensible → sub-format
      fmt = {
        format, channels: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), byteRate: b.readUInt32LE(p + 16),
        blockAlign: b.readUInt16LE(p + 20), bits: b.readUInt16LE(p + 22),
      };
    }
    if (id === "data") {
      if (!fmt) return null;
      const dataOffset = p + 8;
      const dataSize = size === 0 || size === 0xffffffff || dataOffset + size > total ? total - dataOffset : size;
      return { ...fmt, dataOffset, dataSize };
    }
    p += 8 + size + (size & 1);
  }
  return null;
}

/** Mono float samples from interleaved PCM. */
function toMono(pcm: Buffer, w: WavInfo): Float32Array {
  const bytes = w.bits / 8;
  const frames = Math.floor(pcm.length / w.blockAlign);
  const out = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let c = 0; c < w.channels; c++) {
      const o = f * w.blockAlign + c * bytes;
      let v = 0;
      if (w.format === 3 && w.bits === 32) v = pcm.readFloatLE(o);
      else if (w.bits === 16) v = pcm.readInt16LE(o) / 32768;
      else if (w.bits === 24) v = pcm.readIntLE(o, 3) / 8388608;
      else if (w.bits === 32) v = pcm.readInt32LE(o) / 2147483648;
      else if (w.bits === 8) v = (pcm[o] - 128) / 128;
      s += v;
    }
    out[f] = s / w.channels;
  }
  return out;
}

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
        const ar = re[i + k + len / 2], ai = im[i + k + len / 2];
        const xr = ar * wr - ai * wi, xi = ar * wi + ai * wr;
        re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi;
        re[i + k] += xr; im[i + k] += xi;
      }
    }
  }
}

/**
 * Loudness, plus the highest frequency with real content. A WAV made from an MP3 has
 * almost nothing above ~16 kHz (128 kbps) or ~19 kHz (192 kbps).
 */
function analyse(x: Float32Array, rate: number) {
  let sq = 0;
  for (const v of x) sq += v * v;
  const rmsDb = 10 * Math.log10(sq / Math.max(x.length, 1) + 1e-20);
  const N = 4096;
  const power = new Float64Array(N / 2);
  let windows = 0;
  for (let s = 0; s + N <= x.length && windows < 200; s += N * 2) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
    fft(re, im);
    for (let k = 0; k < N / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k];
    windows++;
  }
  if (!windows) return { rmsDb, cutoffHz: null as number | null };
  const hz = (k: number) => (k * rate) / N;
  const band = (a: number, b: number) => {
    let s = 0, n = 0;
    for (let k = 0; k < N / 2; k++) if (hz(k) >= a && hz(k) < b) { s += power[k]; n++; }
    return s / Math.max(n, 1);
  };
  const ref = band(1000, 8000);
  // Highest 500 Hz band that is within 70 dB of the midrange (MP3 encoders cut off at ~16–19 kHz).
  let cutoffHz = 0;
  for (let f = 500; f + 500 <= Math.min(rate / 2, 22000); f += 500) {
    if (10 * Math.log10(band(f, f + 500) / ref + 1e-30) > -70) cutoffHz = f + 500;
  }
  return { rmsDb, cutoffHz };
}

// ---------- checks ----------

type PreviewRef = { fp: number[]; duration: number } | null;

function matchPreview(c: FileCheck, fp: number[], preview: PreviewRef) {
  if (!preview) return;
  const score = similarity(preview.fp, fp, 80, 30);
  c.info.match = Math.round(score * 100);
  if (score < 0.6) c.issues.push("It doesn't sound like the same beat as your preview.");
  else if (score < 0.75) c.warnings.push("Could only partly match it to your preview.");
}

function checkLength(c: FileCheck, seconds: number, preview: PreviewRef) {
  c.info.seconds = Math.round(seconds);
  if (seconds < 30) c.issues.push(`It's only ${Math.round(seconds)} seconds long.`);
  else if (preview && seconds < preview.duration - 5) c.issues.push(`It's shorter than your preview (${Math.round(seconds)}s vs ${Math.round(preview.duration)}s) — it may be cut off.`);
}

export async function checkMp3(url: string, preview: PreviewRef): Promise<FileCheck> {
  const c: FileCheck = { ok: true, issues: [], warnings: [], info: {} };
  const { buf, total } = await fetchRange(url, 0, 8 * MB - 1);
  c.info.size_mb = +(total / MB).toFixed(1);
  const m = parseMp3(buf, total);
  if (!m) { c.issues.push("This isn't a playable MP3 file."); c.ok = false; return c; }
  Object.assign(c.info, { kbps: m.bitrate, sample_rate: m.rate, vbr: m.vbr });
  if (m.bitrate < 128) c.issues.push(`Quality is too low (${m.bitrate} kbps). Export at 320 kbps.`);
  else if (m.bitrate < 192) c.warnings.push(`Low quality (${m.bitrate} kbps). 320 kbps is standard.`);
  if (m.rate < 44100) c.warnings.push(`Sample rate is ${m.rate} Hz (44100 is standard).`);
  checkLength(c, m.duration, preview);
  try { matchPreview(c, (await fingerprintBuffer(buf, "mp3")).fp, preview); } catch { c.warnings.push("Couldn't compare it with the preview."); }
  c.ok = c.issues.length === 0;
  return c;
}

export async function checkWav(url: string, preview: PreviewRef): Promise<FileCheck> {
  const c: FileCheck = { ok: true, issues: [], warnings: [], info: {} };
  const head = await fetchRange(url, 0, 256 * 1024 - 1);
  c.info.size_mb = +(head.total / MB).toFixed(1);
  const w = parseWav(head.buf, head.total);
  if (!w || ![1, 3].includes(w.format) || !w.channels || !w.blockAlign) {
    c.issues.push("This isn't a playable WAV file."); c.ok = false; return c;
  }
  const seconds = w.dataSize / w.byteRate;
  Object.assign(c.info, { sample_rate: w.rate, bit_depth: w.bits, channels: w.channels });
  if (w.rate < 44100) c.issues.push(`Sample rate is ${w.rate} Hz. Export at 44100 Hz or higher.`);
  if (w.bits < 16) c.issues.push(`Bit depth is ${w.bits}-bit. Export at 16 or 24-bit.`);
  checkLength(c, seconds, preview);

  // First two minutes: enough to fingerprint and to measure quality.
  const want = Math.min(w.dataSize, Math.floor((w.byteRate * FP_SECONDS) / w.blockAlign) * w.blockAlign);
  const { buf: pcm } = await fetchRange(url, w.dataOffset, w.dataOffset + want - 1);
  const header = Buffer.from(head.buf.subarray(0, w.dataOffset));
  header.writeUInt32LE(w.dataOffset - 8 + pcm.length, 4);
  header.writeUInt32LE(pcm.length, w.dataOffset - 4);
  try { matchPreview(c, (await fingerprintBuffer(Buffer.concat([header, pcm]), "wav")).fp, preview); } catch { c.warnings.push("Couldn't compare it with the preview."); }

  const a = analyse(toMono(pcm, w), w.rate);
  c.info.loudness_db = Math.round(a.rmsDb);
  c.info.cutoff_khz = a.cutoffHz ? +(a.cutoffHz / 1000).toFixed(1) : null;
  if (a.rmsDb < -60) c.issues.push("The file is silent.");
  else if (a.cutoffHz && w.rate >= 44100 && a.cutoffHz <= 18000) {
    c.warnings.push(`Looks converted from a low-quality MP3 (nothing above ${(a.cutoffHz / 1000).toFixed(1)} kHz). Export the WAV straight from your DAW.`);
  }
  c.ok = c.issues.length === 0;
  return c;
}

// ---------- ZIP (reads only the file list, not the whole archive) ----------

const AUDIO = ["wav", "mp3", "aif", "aiff", "flac", "ogg", "m4a"];
const DANGER = ["exe", "msi", "bat", "cmd", "com", "scr", "ps1", "vbs", "vbe", "js", "jse", "jar", "apk", "dmg", "pkg", "sh",
  "lnk", "dll", "sys", "reg", "hta", "iso", "img", "docm", "xlsm", "pptm", "app", "msix", "appx", "cpl", "pif", "url"];
const ARCHIVES = ["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz"];
const KIT_OK = ["mid", "midi", "fxp", "fxb", "vital", "vitalbank", "nmsv", "h2p", "fst", "flp", "als", "ptx", "logicx", "rx2",
  "sfz", "nki", "nkm", "txt", "pdf", "md", "rtf", "jpg", "jpeg", "png", "webp", "gif", "json", "xml", "adg", "adv", "serumpreset", "fxpreset", "ksd", "spf"];
const JUNK = (n: string) => n.startsWith("__MACOSX/") || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(n) || /(^|\/)\._/.test(n);

async function zipEntries(url: string) {
  const { buf: probe, total } = await fetchRange(url, 0, 3);
  if (probe.readUInt32LE(0) !== 0x04034b50) throw new Error("notzip");
  const tailLen = Math.min(total, 65557);
  const { buf: tail } = await fetchRange(url, total - tailLen, total - 1);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("notzip");
  let count = tail.readUInt16LE(eocd + 10);
  let cdSize = tail.readUInt32LE(eocd + 12);
  let cdOffset = tail.readUInt32LE(eocd + 16);
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff || count === 0xffff) {
    const loc = eocd - 20;
    if (loc < 0 || tail.readUInt32LE(loc) !== 0x07064b50) throw new Error("notzip");
    const z64 = Number(tail.readBigUInt64LE(loc + 8));
    const { buf: rec } = await fetchRange(url, z64, z64 + 55);
    if (rec.readUInt32LE(0) !== 0x06064b50) throw new Error("notzip");
    count = Number(rec.readBigUInt64LE(32));
    cdSize = Number(rec.readBigUInt64LE(40));
    cdOffset = Number(rec.readBigUInt64LE(48));
  }
  if (cdSize > 8 * MB) throw new Error("toomany");
  const { buf: cd } = await fetchRange(url, cdOffset, cdOffset + cdSize - 1);
  const entries: { name: string; size: number; encrypted: boolean; dir: boolean }[] = [];
  for (let p = 0; p + 46 <= cd.length && entries.length < count;) {
    if (cd.readUInt32LE(p) !== 0x02014b50) break;
    const flags = cd.readUInt16LE(p + 8);
    let size = cd.readUInt32LE(p + 24);
    const nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32);
    const name = cd.toString(flags & 0x800 ? "utf8" : "latin1", p + 46, p + 46 + nl).replace(/\\/g, "/");
    if (size === 0xffffffff) {
      // Zip64 extra field holds the real size.
      for (let e = p + 46 + nl; e + 4 <= p + 46 + nl + xl;) {
        const id = cd.readUInt16LE(e), len = cd.readUInt16LE(e + 2);
        if (id === 1 && len >= 8) { size = Number(cd.readBigUInt64LE(e + 4)); break; }
        e += 4 + len;
      }
    }
    entries.push({ name, size, encrypted: !!(flags & 1), dir: name.endsWith("/") });
    p += 46 + nl + xl + cl;
  }
  return { entries, total };
}

export async function checkZip(url: string, kind: "stems" | "kit"): Promise<FileCheck> {
  const c: FileCheck = { ok: true, issues: [], warnings: [], info: {} };
  let z: Awaited<ReturnType<typeof zipEntries>>;
  try { z = await zipEntries(url); } catch (e) {
    if (e instanceof Error && e.message === "missing") throw e;
    c.issues.push(e instanceof Error && e.message === "toomany" ? "The ZIP has too many files." : "This isn't a valid ZIP file.");
    c.ok = false;
    return c;
  }
  const files = z.entries.filter((e) => !e.dir && !JUNK(e.name));
  const ext = (n: string) => (n.split("/").pop()!.includes(".") ? n.split(".").pop()!.toLowerCase() : "");
  const audio = files.filter((f) => AUDIO.includes(ext(f.name)) && f.size > 1024);
  const danger = files.filter((f) => DANGER.includes(ext(f.name)) || /\.app\//i.test(f.name));
  const nested = files.filter((f) => ARCHIVES.includes(ext(f.name)));
  const unsafePath = files.filter((f) => f.name.startsWith("/") || /(^|\/)\.\.(\/|$)/.test(f.name) || /^[a-z]:/i.test(f.name));
  const unpacked = files.reduce((s, f) => s + f.size, 0);
  Object.assign(c.info, { files: files.length, audio_files: audio.length, size_mb: +(z.total / MB).toFixed(1), unpacked_mb: +(unpacked / MB).toFixed(0) });

  if (danger.length) c.issues.push(`Contains files that aren't allowed: ${danger.slice(0, 3).map((f) => f.name.split("/").pop()).join(", ")}.`);
  if (nested.length) c.issues.push("Contains another archive inside it. Put the files directly in one ZIP.");
  if (z.entries.some((e) => e.encrypted)) c.issues.push("The ZIP is password-protected.");
  if (unsafePath.length) c.issues.push("Contains files with unsafe paths.");
  if (unpacked > 4096 * MB || (z.total > 0 && unpacked / z.total > 200)) c.issues.push("The ZIP unpacks to an unusually large size.");

  if (kind === "stems") {
    if (audio.length < 2) c.issues.push(audio.length ? "Only one audio file inside. Stems should be separate tracks (drums, bass, melody…)." : "No audio files inside.");
    else if (!audio.some((f) => ["wav", "aif", "aiff", "flac"].includes(ext(f.name)))) c.warnings.push("Stems are MP3 only. Buyers expect WAV stems.");
  } else {
    const useful = files.filter((f) => AUDIO.includes(ext(f.name)) || KIT_OK.includes(ext(f.name)));
    if (!useful.length) c.issues.push("No sounds, MIDI or presets inside.");
  }
  const other = files.filter((f) => !AUDIO.includes(ext(f.name)) && !KIT_OK.includes(ext(f.name)) && !danger.includes(f) && !nested.includes(f));
  if (other.length) c.warnings.push(`Has ${other.length} other file${other.length > 1 ? "s" : ""} (e.g. ${other[0].name.split("/").pop()}).`);
  c.ok = c.issues.length === 0;
  return c;
}

// ---------- orchestration ----------

async function previewRef(previewPath: string | null): Promise<PreviewRef> {
  const url = publicUrl(previewPath);
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await fingerprintBuffer(Buffer.from(await res.arrayBuffer()), "mp3");
  } catch { return null; }
}

async function guarded(fn: () => Promise<FileCheck>): Promise<FileCheck> {
  try { return await fn(); } catch (e) {
    const missing = e instanceof Error && e.message === "missing";
    return {
      ok: !missing, issues: missing ? ["The file is missing. Upload it again."] : [],
      warnings: missing ? [] : ["The check couldn't finish. It will run again."], info: {},
    };
  }
}

/** Checks every file of a beat or kit that buyers receive, and records the result. */
export async function checkFiles(supabase: SupabaseClient, kind: "beat" | "kit", id: string) {
  const secret = process.env.FINGERPRINT_SECRET;
  if (!secret) throw new Error("FINGERPRINT_SECRET is not set");
  const sign = async (p: string) => {
    const { data, error } = await supabase.storage.from("masters").createSignedUrl(p, 900);
    if (error || !data) throw new Error("missing");
    return data.signedUrl;
  };
  const checks: FileChecks = {};
  if (kind === "beat") {
    const { data: b } = await supabase.from("beats").select("producer_id, preview_path, has_mp3, has_wav, has_stems").eq("id", id).single();
    if (!b) throw new Error("Beat not found");
    const base = `${b.producer_id}/${id}`;
    const preview = b.has_mp3 || b.has_wav ? await previewRef(b.preview_path) : null;
    if (b.has_mp3) checks.mp3 = await guarded(async () => checkMp3(await sign(`${base}/master.mp3`), preview));
    if (b.has_wav) checks.wav = await guarded(async () => checkWav(await sign(`${base}/master.wav`), preview));
    if (b.has_stems) checks.stems = await guarded(async () => checkZip(await sign(`${base}/stems.zip`), "stems"));
  } else {
    const { data: k } = await supabase.from("sound_kits").select("producer_id, has_file").eq("id", id).single();
    if (!k) throw new Error("Kit not found");
    if (k.has_file) checks.kit = await guarded(async () => checkZip(await sign(`${k.producer_id}/kits/${id}/kit.zip`), "kit"));
  }
  const problems = Object.entries(checks).filter(([, c]) => !c.ok).map(([k]) => k);
  const { error } = await supabase.rpc("record_file_check", { p_secret: secret, p_kind: kind, p_id: id, p_checks: checks, p_problems: problems });
  if (error) throw new Error(error.message);
  return { checks, problems };
}

/** Admin catch-up: checks beats and kits whose files were never checked. */
export async function fileSweep(supabase: SupabaseClient, limit = 3) {
  const secret = process.env.FINGERPRINT_SECRET;
  if (!secret) return 0;
  const { data } = await supabase.rpc("file_check_queue", { p_secret: secret, p_limit: limit });
  let done = 0;
  for (const row of (data ?? []) as { kind: "beat" | "kit"; id: string }[]) {
    try { await checkFiles(supabase, row.kind, row.id); done++; } catch { /* next time */ }
  }
  return done;
}
