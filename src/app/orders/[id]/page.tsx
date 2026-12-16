import { TrackOnMount } from "@/components/track-on-mount";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyField, PaymentProofForm } from "@/components/pay-box";
import { StatusBadge } from "@/components/status";
import { cancelOrder, reportFileProblem } from "@/app/actions/shop";
import { ActionForm, Submit } from "@/components/forms";
import { requireUser } from "@/lib/auth";
import { FILE_PROBLEMS, LICENCE_FILES, LICENCES, type LicenceType } from "@/lib/constants";
import { PageHeader } from "@/components/page-header";
import { date, pkr } from "@/lib/utils";

export const metadata = { title: "Order" };

type Item = {
  id: string; beat_id: string | null; kit_id: string | null; beat_title: string; producer_name: string; licence_type: LicenceType | null;
  price_pkr: number; list_price_pkr: number | null; discount_pkr: number; coupon_code: string | null; licence_code: string;
  beat: { has_mp3: boolean; has_wav: boolean; has_stems: boolean; preview_path: string | null } | null;
  kit: { has_file: boolean } | null;
};

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const { id } = await params;
  const { placed } = await searchParams;
  const { supabase, user } = await requireUser(`/orders/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: order } = await supabase
    .from("orders")
    .select("*, order_items(id, beat_id, kit_id, beat_title, producer_name, licence_type, price_pkr, list_price_pkr, discount_pkr, coupon_code, licence_code, beat:beats(has_mp3, has_wav, has_stems, preview_path), kit:sound_kits(has_file))")
    .eq("id", id)
    .eq("buyer_id", user.id)
    .maybeSingle();
  if (!order) notFound();
  const items = order.order_items as Item[];
  const { data: s } = await supabase.from("site_settings").select("*").single();
  const gaItems = items.map((i) => ({ item_id: i.beat_id ?? i.kit_id, item_name: i.beat_title, item_variant: i.licence_type ?? "kit", item_category: i.kit_id ? "kit" : "beat", affiliation: i.producer_name, price: i.price_pkr, quantity: 1 }));
  return (
    <div className="space-y-6">
      {order.status === "paid" && (order.total_pkr > 0
        ? <TrackOnMount event="purchase" once={`purchase:${order.id}`} params={{ transaction_id: order.order_number, currency: "PKR", value: order.total_pkr, items: gaItems }} />
        : <TrackOnMount event="free_download" once={`free:${order.id}`} params={{ items: gaItems }} />)}
      <PageHeader eyebrow="Order" title={<span className="font-mono">{order.order_number}</span>} small
        sub={<>Placed {date(order.created_at)} · Licensee: <b className="text-sand">{order.buyer_name}</b></>}>
        <StatusBadge status={order.status} />
      </PageHeader>
      <div className="mx-auto max-w-3xl space-y-6">

      {placed && (
        <div className="card relative overflow-hidden border-teal/40 p-6">
          <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-teal/20 blur-3xl" />
          <p className="relative text-2xl font-bold">{order.status === "paid" ? "You're all set! 🎉" : "Order placed! 🎉"}</p>
          <p className="relative mt-1 text-sm text-muted">
            {order.status === "paid"
              ? "Your licences and downloads are ready below."
              : <>Send <b className="text-sand">{pkr(order.total_pkr)}</b> using the details below, then enter your transaction ID. Your downloads unlock as soon as we confirm the payment.</>}
          </p>
        </div>
      )}

      {order.status === "pending_payment" && (
        <div className="card space-y-6 border-saffron/50 p-5 shadow-[0_30px_80px_-40px_rgb(255_139_26/0.6)] sm:p-6">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-widest text-muted uppercase">Amount to send</p>
            <p className="h-display mt-1 text-4xl text-saffron">{pkr(order.total_pkr)}</p>
            <p className="mt-1 text-xs text-muted">Unpaid orders are cancelled automatically after 24 hours.</p>
          </div>

          {order.payment_reference ? (
            <div className="rounded-2xl border border-teal/40 bg-teal/[0.07] p-4 text-sm">
              <p className="font-bold text-teal">Payment details received ✓</p>
              <p className="mt-1 text-muted">Transaction ID <b className="font-mono text-sand">{order.payment_reference}</b>{order.payment_proof_path && " + screenshot"}. We&apos;re checking it — usually within a few hours. Your downloads unlock right here once it&apos;s confirmed.</p>
            </div>
          ) : null}

          <div className="grid gap-5 sm:grid-cols-[260px_minmax(0,1fr)] sm:items-center">
            {s?.qr_url && (
              <div className="mx-auto w-full max-w-[280px] text-center">
                <div className="rounded-2xl bg-white p-3 shadow-[0_20px_60px_-30px_rgb(255_139_26/0.7)]"><img src={s.qr_url} alt="Easypaisa QR code" className="aspect-square w-full [image-rendering:pixelated]" /></div>
                <p className="mt-2 text-xs text-muted">Scan with Easypaisa, JazzCash or any banking app</p>
              </div>
            )}
            <div className="min-w-0 space-y-2">
              {s?.raast_id && <CopyField label="Raast ID / Easypaisa number" value={s.raast_id} big />}
              {s?.account_title && <CopyField label="Account title" value={s.account_title} />}
              {s?.iban && <CopyField label={`IBAN${s.bank_name ? ` · ${s.bank_name}` : ""}`} value={s.iban} />}
              <CopyField label="Write this in the payment note" value={order.order_number} />
            </div>
          </div>

          <details className="rounded-xl bg-white/[0.03] p-4 text-sm">
            <summary className="cursor-pointer font-semibold">How to pay</summary>
            <ul className="mt-3 space-y-2 text-muted">
              <li><b className="text-sand">Easypaisa:</b> Send Money → Easypaisa account → enter the number above.</li>
              <li><b className="text-sand">JazzCash / any bank app:</b> Send Money → Raast ID (or &ldquo;Easypaisa&rdquo; as the bank) → enter the number above. Raast transfers are free and instant.</li>
              <li><b className="text-sand">Bank transfer:</b> use the IBAN above.</li>
              <li>Check the name shows <b className="text-sand">{s?.account_title}</b> before you confirm.</li>
            </ul>
          </details>
          {!s?.raast_id && !s?.iban && <p className="text-sm text-henna">Payment details are being set up. We&apos;ll message you shortly.</p>}

          <div className="border-t border-line pt-5">
            <h2 className="mb-3 font-bold">{order.payment_reference ? "Need to change something?" : "Paid? Tell us"}</h2>
            <PaymentProofForm orderId={order.id} userId={user.id} reference={order.payment_reference} />
          </div>
          <form action={cancelOrder}>
            <input type="hidden" name="order_id" value={order.id} />
            <button className="text-xs text-muted hover:text-henna">Cancel this order</button>
          </form>
        </div>
      )}

      {order.status === "refunded" && (
        <div className="card border-henna/50 p-4 text-sm text-henna">This order was refunded. Its licences are no longer valid.</div>
      )}

      <div className="space-y-3">
        {items.map((i) => {
          const isKit = !!i.kit_id;
          const files = isKit || !i.licence_type || i.licence_type === "free" ? [] : LICENCE_FILES[i.licence_type].filter((f) => i.beat?.[`has_${f}`]);
          return (
            <div key={i.id} className="card p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <Link href={isKit ? `/kits/${i.kit_id}` : `/beats/${i.beat_id}`} className="font-semibold hover:text-saffron">{i.beat_title}</Link>
                  <span className="text-sm text-muted"> · {i.producer_name}</span>
                </div>
                <span className="text-right">
                  {i.discount_pkr > 0 && <span className="mr-2 text-xs text-muted line-through">{pkr(i.list_price_pkr)}</span>}
                  <span className="font-semibold">{pkr(i.price_pkr)}</span>
                </span>
              </div>
              <div className="mt-1 text-xs text-muted">
                {isKit ? "Sound kit · royalty-free licence" : LICENCES[i.licence_type!].name} · code <span className="font-mono">{i.licence_code}</span>
                {i.coupon_code && <> · code {i.coupon_code} applied</>}
              </div>
              {order.status === "paid" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href={`/api/licence/${i.licence_code}`} className="btn-primary">Licence PDF</a>
                  {isKit && i.kit?.has_file && <a href={`/api/download?item=${i.id}&file=kit`} className="btn-ghost">Download kit (ZIP)</a>}
                  {i.licence_type === "free" && <a href={`/api/download?item=${i.id}&file=preview`} className="btn-ghost">Tagged MP3</a>}
                  {files.map((f) => (
                    <a key={f} href={`/api/download?item=${i.id}&file=${f}`} className="btn-ghost">
                      {f === "stems" ? "Stems (ZIP)" : f.toUpperCase()}
                    </a>
                  ))}
                </div>
              )}
              {order.status === "paid" && i.licence_type !== "free" && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-xs text-muted hover:text-sand">Problem with these files?</summary>
                  <ActionForm action={reportFileProblem} className="mt-3 space-y-2">
                    <input type="hidden" name="item_id" value={i.id} />
                    <select name="problem" required defaultValue="" className="input">
                      <option value="" disabled>What&apos;s wrong?</option>
                      {FILE_PROBLEMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
                    <textarea name="details" rows={2} maxLength={1500} className="input" placeholder="Anything that helps us check (which file, what you hear)" />
                    <Submit>Send to SurBazaar</Submit>
                  </ActionForm>
                </details>
              )}
            </div>
          );
        })}
      </div>
      {order.status === "paid" && <p className="text-xs text-muted">Download links are generated fresh each time and expire after a few minutes.</p>}
      </div>
    </div>
  );
}
