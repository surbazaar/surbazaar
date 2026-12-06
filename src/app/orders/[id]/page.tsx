import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { cancelOrder, submitReference } from "@/app/actions/shop";
import { requireUser } from "@/lib/auth";
import { LICENCE_FILES, LICENCES, PAYMENT_METHODS, type LicenceType } from "@/lib/constants";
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
  const method = PAYMENT_METHODS.find((m) => m.id === order.payment_method) ?? PAYMENT_METHODS[3];
  // Account details per method; the chosen one is shown first.
  const rows: Record<string, [string, string | null | undefined, boolean?][]> = {
    jazzcash: [["JazzCash number", s?.jazzcash, true], ["Account title", s?.account_title]],
    easypaisa: [["Easypaisa number", s?.easypaisa, true], ["Account title", s?.account_title]],
    raast: [["Raast ID", s?.raast_id, true], ["Account title", s?.account_title]],
    bank_transfer: [["Bank", s?.bank_name], ["Account title", s?.account_title], ["IBAN", s?.iban, true]],
  };
  const chosen = rows[method.id].filter(([, v]) => v);
  const others = PAYMENT_METHODS.filter((m) => m.id !== method.id && rows[m.id].some(([, v, key]) => key && v));

  return (
    <div className="space-y-6">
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
              : <>Pay <b className="text-sand">{pkr(order.total_pkr)}</b> with {method.name} using the details below. Your downloads unlock as soon as we confirm the payment.</>}
          </p>
        </div>
      )}

      {order.status === "pending_payment" && (
        <div className="card space-y-5 border-saffron/50 p-6 shadow-[0_30px_80px_-40px_rgb(255_139_26/0.6)]">
          <ol className="grid gap-3 text-sm sm:grid-cols-3">
            {[`Send ${pkr(order.total_pkr)} via ${method.name}`, "Enter the transaction ID below", "Download once confirmed"].map((t, i) => (
              <li key={t} className="flex items-center gap-3 rounded-xl bg-white/[0.03] p-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-saffron text-xs font-bold text-ink">{i + 1}</span>{t}
              </li>
            ))}
          </ol>
          <h2 className="h-display text-xl">Pay {pkr(order.total_pkr)} with {method.name}</h2>
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[180px_1fr]">
            {chosen.map(([k, v, key]) => (<Fragment key={k}><dt className="text-muted">{k}</dt><dd className={key ? "font-mono text-base font-bold" : ""}>{v}</dd></Fragment>))}
            <dt className="text-muted">Amount</dt><dd className="font-bold">{pkr(order.total_pkr)}</dd>
            <dt className="text-muted">Reference / note</dt><dd className="font-mono font-bold text-saffron">{order.order_number}</dd>
          </dl>
          {!chosen.some(([, , key]) => key) && (
            <p className="text-sm text-henna">{method.name} details are being set up. We&apos;ll message you, or pay with another method below.</p>
          )}
          {others.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted hover:text-sand">Pay another way instead</summary>
              <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[180px_1fr]">
                {others.flatMap((m) => rows[m.id].filter(([, v, key]) => key && v).map(([k, v]) => (<Fragment key={m.id + k}><dt className="text-muted">{k}</dt><dd className="font-mono">{v}</dd></Fragment>)))}
              </dl>
            </details>
          )}
          {s?.payment_note && <p className="text-sm text-muted">{s.payment_note}</p>}
          <ActionForm action={submitReference} className="space-y-2 border-t border-line pt-4">
            <input type="hidden" name="order_id" value={order.id} />
            <label className="label" htmlFor="reference">After paying, enter the transaction ID</label>
            <div className="flex gap-2">
              <input id="reference" name="reference" defaultValue={order.payment_reference ?? ""} required className="input" placeholder="e.g. TID 0123456789" />
              <Submit>Submit</Submit>
            </div>
          </ActionForm>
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
            </div>
          );
        })}
      </div>
      {order.status === "paid" && <p className="text-xs text-muted">Download links are generated fresh each time and expire after a few minutes.</p>}
      </div>
    </div>
  );
}
