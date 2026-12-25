import type { Metadata } from "next";
import Link from "next/link";
import { INSTAGRAM, SHOW_KITS } from "@/lib/constants";
import { Analytics } from "@/components/analytics";
import { HelpButton } from "@/components/help-button";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Logo } from "@/components/logo";
import { PlayerProvider } from "@/components/player";
import { AccountMenu } from "@/components/account-menu";
import { getSession } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";

export const metadata: Metadata = {
  title: { default: "SurBazaar — Beats, licences & sound kits", template: "%s · SurBazaar" },
  description:
    "Buy and sell beats with clear licences and local payments. Desi hip-hop, Punjabi, Sufi fusion and more from vetted Pakistani producers.",
  applicationName: "SurBazaar",
  // Fixed, square icon URLs (served from /public). Google Search needs a square icon at a URL that never changes,
  // so don't move these back to src/app: Next.js would add a changing ?hash to each link.
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48 96x96", type: "image/x-icon" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

async function Header() {
  const { user, profile, supabase } = await getSession();
  let cartCount = 0;
  let alerts = 0;
  let producerStatus: string | null = null;
  if (user) {
    const [{ count: beats }, { count: kits }, { data: producer }, { data: a }] = await Promise.all([
      supabase.from("cart_items").select("*", { count: "exact", head: true }),
      supabase.from("cart_kits").select("*", { count: "exact", head: true }),
      supabase.from("producer_profiles").select("status").eq("user_id", user.id).maybeSingle(),
      supabase.rpc("unread_notifications"),
    ]);
    cartCount = (beats ?? 0) + (kits ?? 0);
    alerts = (a as number | null) ?? 0;
    producerStatus = producer?.status ?? null;
  }
  const isAdmin = profile?.role === "admin";
  const nav = [
    ["/feed", "Feed"],
    ["/beats", "Tracks"],
    ...(SHOW_KITS ? [["/kits", "Sound Kits"]] : []),
    ["/musicians", "Musicians"],
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <Logo />
        <nav className="hidden shrink-0 items-center gap-4 text-sm text-muted lg:flex">
          {nav.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap hover:text-sand">{l}</Link>)}
        </nav>
        <form action="/search" className="mx-auto hidden w-full max-w-md min-w-0 md:block">
          <label className="relative block">
            <span className="sr-only">Search</span>
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="q" placeholder="Search tracks, musicians…" className="input rounded-full pl-9" />
          </label>
        </form>
        <div className="ml-auto flex shrink-0 items-center gap-2 text-sm">
          {isAdmin ? (
            <Link href="/admin" className="hidden whitespace-nowrap font-semibold text-saffron xl:block">Admin panel</Link>
          ) : producerStatus !== "approved" && (
            <Link href="/sell" className="hidden whitespace-nowrap text-muted hover:text-sand xl:block">Start selling</Link>
          )}
          {user ? (
            <>
              <IconLink href="/notifications" label="Notifications" badge={alerts}>
                <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16ZM10 20.5a2 2 0 0 0 4 0" />
              </IconLink>
              {!isAdmin && (
                <IconLink href="/cart" label="Cart" badge={cartCount}>
                  <path d="M3 4h2l2.4 11h11L21 7H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" />
                </IconLink>
              )}
              <AccountMenu
                name={profile?.display_name ?? ""}
                email={profile?.email ?? user.email ?? null}
                role={profile?.role ?? "buyer"}
                producerStatus={producerStatus}
                signOut={signOut}
              />
            </>
          ) : (
            <>
              <Link href="/login" className="px-2 text-muted hover:text-sand">Sign in</Link>
              <Link href="/signup" className="btn-primary">Join free</Link>
            </>
          )}
        </div>
      </div>
      <div className="flex items-center gap-4 overflow-x-auto px-4 pb-2 text-sm text-muted lg:hidden">
        {nav.map(([h, l]) => <Link key={h} href={h} className="shrink-0 whitespace-nowrap">{l}</Link>)}
        <Link href="/search" className="shrink-0 md:hidden">Search</Link>
        {isAdmin ? <Link href="/admin" className="shrink-0 text-saffron">Admin</Link>
          : producerStatus !== "approved" && <Link href="/sell" className="shrink-0">Sell</Link>}
      </div>
    </header>
  );
}

function IconLink({ href, label, badge, children }: { href: string; label: string; badge: number; children: React.ReactNode }) {
  return (
    <Link href={href} aria-label={label} title={label} className="relative grid h-9 w-9 place-items-center rounded-full border border-line text-sand hover:border-saffron hover:text-saffron">
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">{children}</svg>
      {badge > 0 && (
        <span className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-saffron px-1 text-[10px] font-bold text-ink">{badge > 9 ? "9+" : badge}</span>
      )}
    </Link>
  );
}

function Footer() {
  const cols: [string, [string, string][]][] = [
    ["Marketplace", [["/beats", "Browse tracks"], ...(SHOW_KITS ? [["/kits", "Sound kits"] as [string, string]] : []), ["/musicians", "Musicians"], ["/search", "Search"]]],
    ["Producers", [["/sell", "Start selling"], ["/pricing", "Seller plans"], ["/studio", "Studio"]]],
    ["Licences", [["/licences", "Licence types"], ["/verify", "Verify a licence"], ["/terms", "Terms & content rules"], ["/privacy", "Privacy policy"], ["/refunds", "Payments & refunds"]]],
  ];
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-white/[0.06] pb-28">
      <div className="ajrak pointer-events-none absolute inset-0 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 text-sm text-muted sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs">Original beats from Pakistani producers, licensed properly and paid for in PKR.</p>
          <a href={INSTAGRAM.url} target="_blank" rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sand transition hover:border-saffron hover:text-saffron">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>
            Questions? DM us @{INSTAGRAM.handle}
          </a>
          <p className="mt-6 text-xs text-muted/70">© {new Date().getFullYear()} SurBazaar</p>
        </div>
        {cols.map(([title, links]) => (
          <div key={title}>
            <h3 className="label mb-4 text-sand">{title}</h3>
            <div className="space-y-2.5">
              {links.map(([h, l]) => <Link key={h} href={h} className="block transition hover:translate-x-0.5 hover:text-saffron">{l}</Link>)}
            </div>
          </div>
        ))}
      </div>
    </footer>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <Analytics />
        <PlayerProvider>
          <Header />
          <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
          <Footer />
        <HelpButton />
        </PlayerProvider>
      </body>
    </html>
  );
}
