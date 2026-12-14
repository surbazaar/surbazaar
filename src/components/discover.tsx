"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Filter pill that opens a menu of links (filters live in the URL). */
export function FilterMenu({ label, value, options, wide }: { label: string; value?: string; options: { href: string; label: string; on: boolean }[]; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const active = !!value;
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm transition ${active ? "bg-saffron/15 font-semibold text-saffron" : "text-muted hover:bg-white/5 hover:text-sand"}`}>
        {value ? `${label}: ${value}` : label}
        <svg viewBox="0 0 24 24" className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className={`absolute top-full left-0 z-40 mt-1 max-h-80 overflow-y-auto rounded-xl border border-white/10 bg-panel p-1.5 shadow-2xl shadow-black/60 ${wide ? "w-64" : "w-48"}`}>
          {options.map((o) => (
            <Link key={o.href + o.label} href={o.href} rel="nofollow" scroll={false} onClick={() => setOpen(false)}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition ${o.on ? "bg-saffron/15 font-semibold text-saffron" : "text-sand hover:bg-white/[0.06]"}`}>
              {o.label}{o.on && <span>✓</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Horizontal rail with an arrow button, like the category circles on BeatStars. */
export function Rail({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: true });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const go = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.7, behavior: "smooth" });
  return (
    <div className="relative">
      <div ref={ref} onScroll={update} className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</div>
      {edge.left && <Arrow dir={-1} onClick={() => go(-1)} />}
      {edge.right && <Arrow dir={1} onClick={() => go(1)} />}
    </div>
  );
}

function Arrow({ dir, onClick }: { dir: 1 | -1; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={dir > 0 ? "Scroll right" : "Scroll left"}
      className={`absolute top-[38%] z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-panel/95 text-sand shadow-xl transition hover:border-saffron hover:text-saffron sm:grid ${dir > 0 ? "-right-3" : "-left-3"}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">{dir > 0 ? <path d="m9 6 6 6-6 6" /> : <path d="m15 6-6 6 6 6" />}</svg>
    </button>
  );
}

/** Bottom toast with an OK button; removes ?welcome from the URL when dismissed. */
export function Toast({ message, clearHref }: { message: string; clearHref: string }) {
  const [show, setShow] = useState(true);
  const router = useRouter();
  if (!show) return null;
  return (
    <div role="status" className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 animate-rise items-center gap-4 rounded-xl border border-white/10 bg-panel px-5 py-3.5 text-sm shadow-2xl shadow-black/70">
      <span>{message}</span>
      <span className="h-5 w-px bg-white/15" />
      <button onClick={() => { setShow(false); router.replace(clearHref, { scroll: false }); }} className="font-bold text-saffron hover:text-sand">OK</button>
    </div>
  );
}
