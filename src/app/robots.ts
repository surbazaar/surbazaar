import type { MetadataRoute } from "next";

const SITE = "https://surbazaar.pk";

/**
 * Crawlers may read the public catalogue, but not:
 * - URLs with query strings (feed/browse filters, sort, shuffle, search). These are endless
 *   variations of the same pages and caused a crawler to loop on /feed.
 * - Private or per-user pages.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/favicon.ico", "/icon", "/apple-icon", "/icon-192.png", "/icon-512.png", "/manifest.webmanifest", "/sitemap.xml"],
        disallow: [
          "/*?",
          "/api/",
          "/admin",
          "/studio",
          "/cart",
          "/checkout",
          "/orders",
          "/notifications",
          "/messages",
          "/onboarding",
          "/account",
          "/library",
        ],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
