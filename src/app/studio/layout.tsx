import Link from "next/link";

const LINKS = [
  ["/studio", "Dashboard"],
  ["/studio/upload", "Upload beat"],
  ["/studio/kits", "Sound kits"],
  ["/studio/analytics", "Analytics"],
  ["/studio/sales", "Sales"],
  ["/studio/coupons", "Discount codes"],
  ["/studio/wallet", "Wallet & payouts"],
  ["/studio/profile", "Profile"],
  ["/pricing", "Plan"],
];

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <nav className="flex gap-2 overflow-x-auto border-b border-line pb-4 text-sm">
        <span className="h-display mr-3 shrink-0 text-xl">Studio</span>
        {LINKS.map(([h, l]) => <Link key={h} href={h} className="btn-ghost shrink-0">{l}</Link>)}
      </nav>
      {children}
    </div>
  );
}
