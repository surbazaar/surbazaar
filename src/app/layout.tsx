import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { PlayerProvider } from "@/components/player";
import { AccountMenu } from "@/components/account-menu";
import { getSession } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";

export const metadata: Metadata = {
  title: { default: "SurBazaar — Pakistan's beat marketplace", template: "%s · SurBazaar" },
  description:
    "Buy and sell beats with clear licences and local payments. Desi hip-hop, Punjabi, Sufi fusion and more from vetted Pakistani producers.",
};

async function Header() {
  const { user, profile, supabase } = await getSession();
  let cartCount = 0;
  let unread = 0;
  let producerStatus: string | null = null;
  if (user) {
    const [{ count: beats }, { count: kits }, { data: producer }, { data: u }] = await Promise.all([
      supabase.from("cart_items").select("*", { count: "exact", head: true }),
      supabase.from("cart_kits").select("*", { count: "exact", head: true }),
      supabase.from("producer_profiles").select("status").eq("user_id", user.id).maybeSingle(),
      supabase.rpc("unread_count"),
    ]);
    cartCount = (beats ?? 0) + (kits ?? 0);
    unread = (u as number | null) ?? 0;
    producerStatus = producer?.status ?? null;
  }
  const nav = [
    ["/feed", "Feed"],
    ["/beats", "Tracks"],
    ["/kits", "Sound Kits"],
    ["/musicians", "Musicians"],
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <Link href="/" className="h-display shrink-0 text-2xl">
          Sur<span className="text-saffron">Bazaar</span>
        </Link>
        <nav className="hidden items-center gap-4 text-sm text-muted lg:flex">
          {nav.map(([h, l]) => <Link key={h} href={h} className="hover:text-sand">{l}</Link>)}
        </nav>
        <form action="/search" className="mx-auto hidden w-full max-w-md md:block">
          <label className="relative block">
            <span className="sr-only">Search</span>
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="q" placeholder="Search tracks, kits, musicians…" className="input rounded-full pl-9" />
          </label>
        </form>
        <div className="ml-auto flex shrink-0 items-center gap-2 text-sm">
          {producerStatus !== "approved" && (
            <Link href="/sell" className="hidden text-muted hover:text-sand xl:block">Start selling</Link>
          )}
          {user ? (
            <>
              <IconLink href="/messages" label="Messages" badge={unread}>
                <path d="M4 5h16v11H8l-4 4z" />
              </IconLink>
              <IconLink href="/cart" label="Cart" badge={cartCount}>
                <path d="M3 4h2l2.4 11h11L21 7H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" />
              </IconLink>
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
        {nav.map(([h, l]) => <Link key={h} href={h} className="shrink-0">{l}</Link>)}
        <Link href="/search" className="shrink-0 md:hidden">Search</Link>
        {producerStatus !== "approved" && <Link href="/sell" className="shrink-0">Sell</Link>}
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
  return (
    <footer className="mt-24 border-t border-line pb-28">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm text-muted sm:grid-cols-3">
        <div>
          <div className="h-display text-xl text-sand">Sur<span className="text-saffron">Bazaar</span></div>
          <p className="mt-2">Original beats from Pakistani producers, licensed properly and paid for in PKR.</p>
        </div>
        <div className="space-y-1">
          <Link href="/licences" className="block hover:text-sand">Licence types</Link>
          <Link href="/verify" className="block hover:text-sand">Verify a licence</Link>
          <Link href="/terms" className="block hover:text-sand">Terms & content rules</Link>
        </div>
        <div className="space-y-1">
          <Link href="/sell" className="block hover:text-sand">Start selling</Link>
          <Link href="/pricing" className="block hover:text-sand">Seller plans</Link>
          <Link href="/beats" className="block hover:text-sand">Browse tracks</Link>
          <Link href="/kits" className="block hover:text-sand">Sound kits</Link>
          <Link href="/musicians" className="block hover:text-sand">Musicians</Link>
        </div>
      </div>
    </footer>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <PlayerProvider>
          <Header />
          <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
          <Footer />
        </PlayerProvider>
      </body>
    </html>
  );
}
