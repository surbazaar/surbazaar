/** Sends a Google Analytics event. Safe to call anywhere on the client; does nothing without GA. */
export function track(event: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || !window.gtag) return;
  window.gtag("event", event, params);
}
