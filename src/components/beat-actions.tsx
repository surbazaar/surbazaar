"use client";

import { useState } from "react";
import { usePlayer, type Track } from "./player";

/** "+" add to queue and share buttons for the beat sidebar. */
export function QueueShare({ track, url }: { track: Track | null; url: string }) {
  const { addToQueue } = usePlayer();
  const [note, setNote] = useState<string | null>(null);
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(null), 1800); };
  return (
    <>
      <ActionIcon label="Add to queue" disabled={!track} onClick={() => { if (track) { addToQueue(track); flash("Added to queue"); } }}>
        <path d="M12 5v14M5 12h14" />
      </ActionIcon>
      <ActionIcon label="Share" onClick={async () => {
        try {
          if (navigator.share) await navigator.share({ url });
          else { await navigator.clipboard.writeText(url); flash("Link copied"); }
        } catch { /* share sheet closed */ }
      }}>
        <path d="M12 15V3m0 0L8 7m4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
      </ActionIcon>
      {note && <span role="status" className="absolute -bottom-7 left-1/2 -translate-x-1/2 rounded-md bg-saffron px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-ink">{note}</span>}
    </>
  );
}

function ActionIcon({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="grid h-10 w-10 place-items-center rounded-full text-sand transition hover:bg-white/[0.08] hover:text-saffron disabled:opacity-40">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
    </button>
  );
}
