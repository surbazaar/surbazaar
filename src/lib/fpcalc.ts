import { chmod, copyFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

let binary: Promise<string> | null = null;
/** fpcalc ships in /bin; copy it to /tmp so it is executable on serverless hosts. */
export function fpcalcPath() {
  binary ??= (async () => {
    const src = path.join(process.cwd(), "bin", "fpcalc");
    const dst = path.join(tmpdir(), "fpcalc");
    try { await stat(dst); } catch { await copyFile(src, dst); await chmod(dst, 0o755); }
    return dst;
  })();
  return binary;
}
