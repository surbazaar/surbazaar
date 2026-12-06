"use client";

import { useEffect, useRef, useState } from "react";

type Kind = "audio" | "image" | "zip";

const ICONS: Record<Kind, React.ReactNode> = {
  audio: <path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0" />,
  image: <><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>,
  zip: <><path d="M6 3h9l4 4v14H6z" /><path d="M11 3v2m0 2v2m0 2v2m-1 2h2v3h-2z" /></>,
};

const mb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export type Badge = { label: string; tone?: "public" | "private" | "neutral" };

/**
 * A drag-and-drop file field that still submits as a normal named <input type="file">.
 * `need` shows a red hint when another choice on the form requires this file.
 */
export function FileDrop({
  name, accept, exts, title, hint, kind, badges = [], required, need, maxMb = 50, square,
}: {
  name: string; accept: string; exts: string[]; title: string; hint: string; kind: Kind;
  badges?: Badge[]; required?: boolean; need?: string | null; maxMb?: number; square?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => () => { if (thumb) URL.revokeObjectURL(thumb); }, [thumb]);

  const fileExt = file?.name.split(".").pop()?.toLowerCase() ?? "";
  const warn = !file ? null
    : !exts.includes(fileExt) ? `Use a ${exts.map((x) => `.${x}`).join(" or ")} file.`
    : file.size > maxMb * 1024 * 1024 ? `${mb(file.size)} is over the ${maxMb} MB limit.`
    : null;

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setThumb(f && kind === "image" ? URL.createObjectURL(f) : null);
  };
  // Put a dropped/cleared file into the real input and let the form hear about it.
  const setInput = (f: File | null) => {
    const input = ref.current;
    if (!input) return;
    if (f) {
      const dt = new DataTransfer();
      dt.items.add(f);
      input.files = dt.files;
    } else input.value = "";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  const formats = exts.filter((x) => x !== "jpeg").map((x) => x.toUpperCase()).join(", ");
  const tone = warn ? "border-henna/70 bg-henna/[0.05]"
    : file ? "border-saffron/60 bg-saffron/[0.05]"
    : over ? "border-saffron bg-saffron/[0.08]"
    : need ? "border-dashed border-saffron/50 bg-saffron/[0.03] hover:border-saffron"
    : "border-dashed border-white/15 bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.04]";

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) setInput(f); }}
      className={`relative flex h-full flex-col rounded-2xl border p-4 transition ${tone}`}
    >
      <label htmlFor={name} className="flex flex-1 cursor-pointer gap-4">
        {thumb && !warn ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className={`shrink-0 rounded-xl object-cover ${square ? "h-20 w-20" : "h-12 w-12"}`} />
        ) : (
          <span className={`grid shrink-0 place-items-center rounded-xl ${file && !warn ? "bg-saffron text-ink" : "bg-white/[0.06] text-sand"} ${square ? "h-20 w-20" : "h-12 w-12"}`}>
            {file && !warn ? (
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[kind]}</svg>
            )}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{title}</span>
            {required || need ? <span className="rounded-full bg-saffron/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-saffron uppercase">{required ? "Required" : "Needed"}</span>
              : <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold tracking-wide text-muted uppercase">Optional</span>}
          </span>
          {file ? (
            <span className="mt-1 block truncate text-sm text-sand" title={file.name}>{file.name} <span className="text-muted">· {mb(file.size)}</span></span>
          ) : (
            <span className="mt-1 block text-sm text-muted">{hint}</span>
          )}
          {!file && (
            <span className="mt-2 block text-xs text-muted">
              <span className="font-semibold text-saffron">Browse</span> or drop {formats} here
            </span>
          )}
        </span>
      </label>
      <input ref={ref} id={name} name={name} type="file" accept={accept} onChange={onChange} className="sr-only" />

      {(badges.length > 0 || file) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {badges.map((b) => (
            <span key={b.label} className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              b.tone === "public" ? "bg-teal/15 text-teal" : b.tone === "private" ? "bg-white/[0.07] text-sand" : "bg-white/[0.04] text-muted"}`}>
              {b.label}
            </span>
          ))}
          {file && (
            <span className="ml-auto flex gap-3 text-xs font-semibold">
              <label htmlFor={name} className="cursor-pointer text-muted hover:text-sand">Replace</label>
              <button type="button" onClick={() => setInput(null)} className="text-muted hover:text-henna">Remove</button>
            </span>
          )}
        </div>
      )}
      {warn && <p role="alert" className="mt-2 text-xs font-medium text-henna">{warn}</p>}
      {!warn && need && <p className="mt-2 text-xs font-medium text-saffron">{need}</p>}
    </div>
  );
}
