import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { updateStore } from "@/app/actions/producer";
import { requireProducer } from "@/lib/auth";
import { HOLD_DAYS, genreLabel } from "@/lib/constants";
import { EmptyState } from "@/components/page-header";
import { date, money, pkr } from "@/lib/utils";

export const metadata = { title: "Studio" };

export default async function StudioPage() {
  const { supabase, user, producer } = await requireProducer();
  const [{ data: beats }, { data: wallet }, { data: allowRaw }] = await Promise.all([
    supabase.from("beats").select("id, title, genre, status, plays, review_note, created_at, beat_licences(price_pkr, enabled)").eq("producer_id", user.id).order("created_at", { ascending: false }),
    supabase.rpc("wallet_summary"),
    supabase.rpc("upload_allowance"),
  ]);
  const allow = allowRaw as { verified: boolean; verification: string | null; total: number; free_limit: number; strikes: number } | null;
  const w = wallet?.[0];
  const active = beats?.filter((b) => !["removed", "rejected"].includes(b.status)).length ?? 0;

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Available" value={money(w?.available_pkr)} />
        <Stat label={`In review (${HOLD_DAYS} days)`} value={money(w?.on_hold_pkr)} />
        <Stat label="Lifetime earnings" value={money(w?.lifetime_pkr)} />
        <Stat label="Beats used" value={`${active} / ${producer.beat_limit}`} />
      </div>
      {allow && !allow.verified && (
        <div className={`card flex flex-wrap items-center gap-4 p-5 ${allow.total >= allow.free_limit ? "border-saffron/60" : ""}`}>
          <div className="flex-1 text-sm">
            {allow.verification === "pending" ? (
              <><b className="text-saffron">Verification under review.</b> We&apos;ll unlock unlimited uploads and payouts once it&apos;s approved.</>
            ) : allow.verification === "rejected" ? (
              <><b className="text-henna">Verification needs changes.</b> Fix it to keep uploading and withdraw earnings.</>
            ) : (
              <><b className="text-saffron">{Math.min(allow.total, allow.free_limit)} of {allow.free_limit} free uploads used.</b> Verify your identity (CNIC + selfie) to upload more, withdraw earnings and get the ✓ badge.</>
            )}
          </div>
          {allow.verification !== "pending" && <Link href="/studio/verify" className="btn-primary">Verify now</Link>}
        </div>
      )}
      {!!allow?.strikes && (
        <p className="card border-henna/50 p-4 text-sm text-henna">
          You have {allow.strikes} of 3 strikes. A third strike suspends your account. <Link href="/studio/verify" className="underline">See why</Link>
        </p>
      )}
      {producer.founding && (
        <p className="card border-saffron/50 p-4 text-sm text-saffron">
          Founding producer: you pay {Number(producer.commission_rate) * 100}% commission.
        </p>
      )}

      <div>
        <div className="flex items-center justify-between">
          <h2 className="h-display text-2xl">Your beats</h2>
          <Link href="/studio/upload" className="btn-primary">Upload beat</Link>
        </div>
        {beats?.length ? (
          <div className="card mt-4 overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Title</th><th>Genre</th><th>From</th><th>Plays</th><th>Status</th><th>Uploaded</th></tr></thead>
              <tbody>
                {beats.map((b) => {
                  const prices = b.beat_licences.filter((l) => l.enabled && l.price_pkr > 0).map((l) => l.price_pkr);
                  return (
                    <tr key={b.id}>
                      <td>
                        <Link href={`/studio/beats/${b.id}`} className="link">{b.title}</Link>
                        {b.review_note && <div className="text-xs text-muted">Taken down: {b.review_note}</div>}
                      </td>
                      <td>{genreLabel(b.genre)}</td>
                      <td>{prices.length ? pkr(Math.min(...prices)) : "Free"}</td>
                      <td>{b.plays}</td>
                      <td><StatusBadge status={b.status} /></td>
                      <td className="text-muted">{date(b.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4"><EmptyState title="No beats yet" href="/studio/upload" cta="Upload your first beat">It goes live the moment you publish.</EmptyState></div>
        )}
      </div>

      <details className="card p-6">
        <summary className="cursor-pointer font-semibold">Store profile · <Link href={`/p/${producer.slug}`} className="link">/p/{producer.slug}</Link></summary>
        <ActionForm action={updateStore} className="mt-4 space-y-4">
          <input name="stage_name" defaultValue={producer.stage_name} required className="input" />
          <input name="city" defaultValue={producer.city ?? ""} placeholder="City" className="input" />
          <textarea name="bio" rows={3} defaultValue={producer.bio ?? ""} placeholder="Bio" className="input" />
          <Submit>Save</Submit>
        </ActionForm>
      </details>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card card-hover p-5">
      <div className="label">{label}</div>
      <div className="h-display mt-1 text-2xl">{value}</div>
    </div>
  );
}
