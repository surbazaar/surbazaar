import { Backdrop, Eyebrow } from "@/components/page-header";
import { SubNav } from "@/components/sub-nav";
import { requireAdmin } from "@/lib/auth";

const LINKS: [string, string][] = [
  ["/admin", "Overview"], ["/admin/producers", "Producers"], ["/admin/verifications", "Verifications"], ["/admin/beats", "Uploads"], ["/admin/kits", "Kits"],
  ["/admin/orders", "Orders"], ["/admin/payouts", "Payouts"], ["/admin/reports", "Reports"], ["/admin/settings", "Payment settings"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="space-y-8">
      <div className="relative -mx-4 -mt-8 overflow-hidden border-b border-white/[0.06] px-4 pt-8 pb-5">
        <Backdrop />
        <div className="relative space-y-4">
          <Eyebrow>Admin console</Eyebrow>
          <SubNav links={LINKS} exact={["/admin"]} />
        </div>
      </div>
      {children}
    </div>
  );
}
