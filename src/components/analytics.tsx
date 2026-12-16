"use client";

import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

declare global {
  interface Window { gtag?: (...args: unknown[]) => void }
}

/** Sends a page view on every client-side navigation (the App Router doesn't reload the page). */
function PageViews() {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    if (!GA_ID || !window.gtag) return;
    // Admin and studio pages are internal: keep them out of the numbers.
    if (pathname.startsWith("/admin") || pathname.startsWith("/studio")) return;
    window.gtag("event", "page_view", { page_path: pathname + (search.size ? `?${search}` : ""), page_location: window.location.href });
  }, [pathname, search]);
  return null;
}

/** Google Analytics 4. Does nothing until NEXT_PUBLIC_GA_ID is set in Vercel. */
export function Analytics() {
  if (!GA_ID) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Script id="ga-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${GA_ID}',{send_page_view:false});`}
      </Script>
      <Suspense fallback={null}><PageViews /></Suspense>
    </>
  );
}
