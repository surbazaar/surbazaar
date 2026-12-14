import { redirectAdmin } from "@/lib/admin-guard";
import { Backdrop, Eyebrow } from "@/components/page-header";
import { SubNav } from "@/components/sub-nav";

const LINKS: [string, string][] = [
  ["/studio", "Dashboard"],
  ["/studio/upload", "Upload beat"],
  ["/studio/kits", "Sound kits"],
  ["/studio/analytics", "Analytics"],
  ["/studio/sales", "Sales"],
  ["/studio/licences", "Licence terms"],
  ["/studio/coupons", "Discount codes"],
  ["/studio/wallet", "Wallet & payouts"],
  ["/studio/verify", "Verification"],
  ["/studio/profile", "Profile"],
  ["/pricing", "Plan"],
];

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  await redirectAdmin();
  return (
    <div className="space-y-8">
      <div className="relative -mx-4 -mt-8 overflow-hidden border-b border-white/[0.06] px-4 pt-8 pb-5">
        <Backdrop />
        <div className="relative space-y-4">
          <div className="flex items-center gap-3">
            <Eyebrow>Producer studio</Eyebrow>
          </div>
          <SubNav links={LINKS} exact={["/studio"]} />
        </div>
      </div>
      {children}
    </div>
  );
}
