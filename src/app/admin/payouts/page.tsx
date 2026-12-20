import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { PayoutForm } from "./payout-form";
import { requireAdmin } from "@/lib/auth";
import { date, money } from "@/lib/utils";

export const metadata = { title: "Payouts · Admin" };

export default async function AdminPayouts({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "requested" } = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: payouts } = await supabase
    .from("payouts")
    .select("*, producer:producer_profiles!payouts_producer_id_fkey(stage_name, private:producer_private(legal_name, phone))")
    .eq("status", status)
    .order("created_at")
    .limit(200);
  const total = payouts?.reduce((s, p) => s + p.amount_pkr, 0) ?? 0;
  const proofs = (payouts ?? []).map((p) => p.proof_path).filter(Boolean) as string[];
  const signed = new Map<string, string>();
  if (proofs.length) {
    const { data } = await supabase.storage.from("payout-proofs").createSignedUrls(proofs, 60 * 30);
    data?.forEach((d) => d.path && d.signedUrl && signed.set(d.path, d.signedUrl));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {["requested", "paid", "rejected"].map((s) => (
          <Link key={s} href={`?status=${s}`} className={s === status ? "btn-primary" : "btn-ghost"}>{s}</Link>
        ))}
        <span className="ml-auto text-muted">{payouts?.length ?? 0} payouts · {money(total)}</span>
      </div>
      {status === "requested" && <p className="text-sm text-muted">Weekly batch (Thursday): send each transfer, then add the TID and the transfer screenshot and press Mark paid. The producer gets a notification and can see the screenshot in their Wallet.</p>}
      <div className="card overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Requested</th><th>Producer</th><th>Amount</th><th>Send to</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {payouts?.map((p) => (
              <tr key={p.id}>
                <td className="text-muted">{date(p.created_at)}</td>
                <td>{p.producer?.stage_name}<div className="text-xs text-muted">{p.producer?.private?.legal_name} · {p.producer?.private?.phone}</div></td>
                <td className="font-semibold">{money(p.amount_pkr)}</td>
                <td className="text-xs">{p.method}<div className="font-mono">{p.account}</div><div>{p.account_title}</div></td>
                <td>
                  <StatusBadge status={p.status} />
                  {p.reference && <div className="font-mono text-xs">TID {p.reference}</div>}
                  {p.admin_note && <div className="text-xs text-muted">{p.admin_note}</div>}
                  {p.proof_path && signed.get(p.proof_path) && (
                    <a href={signed.get(p.proof_path)} target="_blank" rel="noreferrer" className="text-xs text-saffron hover:underline">View screenshot</a>
                  )}
                </td>
                <td>
                  {p.status === "requested" && <PayoutForm payoutId={p.id} producerId={p.producer_id} />}
                </td>
              </tr>
            ))}
            {!payouts?.length && <tr><td colSpan={6} className="text-center text-muted">No payouts.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
