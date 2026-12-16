"use client";

import { useEffect } from "react";
import { track } from "@/lib/track";

/**
 * Fires a GA event when a page renders. With `once`, it fires only the first time on this
 * browser (e.g. one `purchase` per order, however often the buyer reopens the order page).
 */
export function TrackOnMount({ event, params = {}, once }: { event: string; params?: Record<string, unknown>; once?: string }) {
  useEffect(() => {
    const key = once ? `sb_ev:${once}` : null;
    try { if (key && localStorage.getItem(key)) return; } catch { /* storage blocked */ }
    // gtag loads after hydration; wait for it briefly.
    let tries = 0;
    const id = setInterval(() => {
      if (window.gtag || ++tries > 20) {
        clearInterval(id);
        if (!window.gtag) return;
        track(event, params);
        try { if (key) localStorage.setItem(key, "1"); } catch { /* ignore */ }
      }
    }, 250);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, once]);
  return null;
}
