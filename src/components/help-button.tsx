"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/components/player";
import { INSTAGRAM } from "@/lib/constants";
import { track } from "@/lib/track";

const IgIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
  </svg>
);

/** Floating "Need help?" button on every page: opens a DM to our Instagram. */
export function HelpButton() {
  const pathname = usePathname();
  const { current } = usePlayer();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Close when tapping elsewhere or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  if (pathname.startsWith("/admin")) return null;

  return (
    // Sits above the music player bar when it's showing.
    <div ref={box} className={`fixed right-4 z-50 transition-[bottom] sm:right-6 ${current ? "bottom-[5.5rem] sm:bottom-24" : "bottom-4 sm:bottom-6"}`}>
      {open && (
        <div role="dialog" aria-label="Contact SurBazaar"
          className="absolute right-0 bottom-full mb-3 w-72 animate-rise rounded-2xl border border-white/10 bg-panel p-5 shadow-2xl shadow-black/70">
          <p className="font-bold text-sand">Need help? 👋</p>
          <p className="mt-1 text-sm text-muted">Questions about a beat, a payment or your files? Message us on Instagram. We usually reply within a few hours.</p>
          <a href={INSTAGRAM.dm} target="_blank" rel="noopener noreferrer"
            onClick={() => track("contact_click", { method: "instagram_dm", page: pathname })}
            className="btn-primary mt-4 flex w-full items-center justify-center gap-2">
            <IgIcon /> Chat on Instagram
          </a>
          <p className="mt-3 text-center text-xs text-muted">
            or see <Link href="/refunds" onClick={() => setOpen(false)} className="text-saffron hover:underline">payments &amp; refunds</Link>
          </p>
        </div>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "Close help" : "Need help? Chat with us"}
        className="flex items-center gap-2 rounded-full bg-saffron px-4 py-3 text-sm font-bold text-ink shadow-lg shadow-black/50 transition hover:scale-105 active:scale-95">
        {open ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>
        )}
        <span className="sm:hidden">{open ? "Close" : "Help"}</span>
        <span className="max-sm:hidden">{open ? "Close" : "Need help?"}</span>
      </button>
    </div>
  );
}
