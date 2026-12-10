import Link from "next/link";
import { ActionForm } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { orderAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { LICENCES, type LicenceType } from "@/lib/constants";
import { date, pkr } from "@/lib/utils";

export const metadata = { title: "Orders · Admin" };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { status = "pending_payment", q } = await searchParams;
  const { supabase } = await requireAdmin();
  let query = supabase
    .from("orders")
    .select("*, order_items(beat_title, producer_name, licence_type, price_pkr)")
    .eq("status", status)
    .gt("total_pkr", 0)
    .order("payment_submitted_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: status === "pending_payment" })
    .limit(100);
  if (q) query = query.ilike("order_number", `%${q.trim()}%`);
  const { data: orders } = await query;
  // Short-lived links to payment screenshots (admins can read the private bucket).
  const proofs = (orders ?? []).filter((o) => o.payment_proof_path).map((o) => o.payment_proof_path as string);
  const signed = new Map<string, string>();
  if (proofs.length) {
    const { data } = await supabase.storage.from("payment-proofs").createSignedUrls(proofs, 60 * 30);
    data?.forEach((d) => { if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl); });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {["pending_payment", "paid", "refunded", "cancelled"].map((s) => (
          <Link key={s} href={`?status=${s}`} className={s === status ? "btn-primary" : "btn-ghost"}>{s.replace("_", " ")}</Link>
        ))}
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="status" value={status} />
          <input name="q" defaultValue={q} placeholder="SB-…" className="input w-40 font-mono" />
          <button className="btn-ghost">Find</button>
        </form>
      </div>
      {status === "pending_payment" && (
        <p className="text-sm text-muted">Open your Easypaisa app → transaction history. Find the same amount and transaction ID, then tap <b className="text-sand">Confirm payment</b>. Orders where the buyer sent a transaction ID are at the top. Never confirm from a screenshot alone.</p>
      )}
      {!orders?.length && <p className="rounded-3xl border border-dashed border-white/10 bg-white/[0.015] p-10 text-center text-muted">No orders.</p>}
      {orders?.map((o) => (
        <div key={o.id} className="card space-y-2 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-lg text-saffron">{o.order_number}</span>
            <StatusBadge status={o.status} />
            <span className="font-semibold">{pkr(o.total_pkr)}</span>
            <span className="text-sm text-muted">{o.buyer_name} · {o.buyer_email} · {date(o.created_at)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>Transaction ID: <b className="font-mono text-base">{o.payment_reference || "— not submitted yet —"}</b></span>
            {o.payment_submitted_at && <span className="text-xs text-muted">sent {date(o.payment_submitted_at)}</span>}
            {o.payment_proof_path && signed.get(o.payment_proof_path) && (
              <a href={signed.get(o.payment_proof_path)} target="_blank" rel="noreferrer" className="btn-ghost px-3 py-1 text-xs">View screenshot</a>
            )}
          </div>
          <ul className="text-sm text-muted">
            {o.order_items.map((i: { beat_title: string; producer_name: string; licence_type: LicenceType | null; price_pkr: number }, n: number) => (
              <li key={n}>{i.beat_title} ({i.producer_name}) · {i.licence_type ? LICENCES[i.licence_type].name : "Sound kit"} · {pkr(i.price_pkr)}</li>
            ))}
          </ul>
          {o.admin_note && <p className="text-xs text-muted">Note: {o.admin_note}</p>}
          {(o.status === "pending_payment" || o.status === "paid") && (
            <ActionForm action={orderAction} className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-3"
              confirm={o.status === "paid" ? "Refund this order? Licences will be revoked and producer earnings reversed." : undefined}>
              <input type="hidden" name="order_id" value={o.id} />
              <input name="note" placeholder="Internal note (bank ref, reason…)" className="input max-w-sm" />
              {o.status === "pending_payment" ? (
                <>
                  <button name="action" value="paid" className="btn-primary">Confirm payment</button>
                  <button name="action" value="cancel" className="btn-ghost">Cancel</button>
                </>
              ) : (
                <button name="action" value="refund" className="btn-danger">Refund</button>
              )}
            </ActionForm>
          )}
        </div>
      ))}
    </div>
  );
}
