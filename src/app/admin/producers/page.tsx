import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { setPlan, setProducerTerms, setVerified } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { date } from "@/lib/utils";

export const metadata = { title: "Producers · Admin" };

export default async function AdminProducers({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "approved" } = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: producers, error: loadError } = await supabase
    .from("producer_profiles")
    .select("*, private:producer_private(*), profile:profiles!producer_profiles_user_id_fkey(email)")
    .eq("status", status)
    .order("created_at");
  const { count: founding } = await supabase.from("producer_profiles").select("*", { count: "exact", head: true }).eq("founding", true);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {["approved", "suspended"].map((s) => (
          <Link key={s} href={`?status=${s}`} className={s === status ? "btn-primary" : "btn-ghost"}>{s}</Link>
        ))}
        <span className="ml-auto text-muted">Founding producers: {founding ?? 0} / 50</span>
      </div>
      {loadError && <p className="card border-henna/60 p-4 text-sm text-henna">Could not load producers: {loadError.message}</p>}
      {!loadError && !producers?.length && <p className="rounded-3xl border border-dashed border-white/10 bg-white/[0.015] p-10 text-center text-muted">Nothing here.</p>}
      {producers?.map((p) => (
        <div key={p.user_id} className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-lg font-semibold">{p.stage_name}</h3>
            <StatusBadge status={p.status} />
            {p.verified && <span className="badge border-teal/60 text-teal">✓ verified</span>}
            {p.founding && <span className="badge border-saffron/50 text-saffron">founding</span>}
            {p.plan === "pro" && <span className="badge border-saffron/50 text-saffron">PRO</span>}
            {p.pro_requested_at && p.plan !== "pro" && <span className="badge border-teal/60 text-teal">wants Pro since {date(p.pro_requested_at)}</span>}
            <span className="text-sm text-muted">{p.city} · applied {date(p.created_at)} · {p.profile?.email}</span>
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <div className="label">Samples</div>
              {p.sample_links.map((l: string) => <a key={l} href={l} target="_blank" rel="noreferrer" className="link block truncate">{l}</a>)}
              {p.bio && <p className="mt-2 text-muted">{p.bio}</p>}
            </div>
            <div>
              <div className="label">KYC & payout (private)</div>
              {p.private?.cnic
                ? <p>{p.private?.legal_name} · CNIC <span className="font-mono">{p.private?.cnic}</span></p>
                : <p className="text-muted">CNIC not added yet (asked before first payout)</p>}
              <p>{p.private?.phone} · {p.private?.payout_method}: {p.private?.payout_account || "—"}</p>
            </div>
          </div>
          <ActionForm action={setProducerTerms} className="flex flex-wrap items-end gap-2 border-t border-white/[0.07] pt-3 text-sm">
              <input type="hidden" name="user_id" value={p.user_id} />
              <label>Commission %<input name="commission" type="number" min={0} max={100} step={0.5} defaultValue={Number(p.commission_rate) * 100} className="input w-24" /></label>
              <label>Beat limit<input name="beat_limit" type="number" min={1} defaultValue={p.beat_limit} className="input w-24" /></label>
              <label>Status
                <select name="status" defaultValue={p.status} className="input">
                  <option value="approved">approved</option><option value="suspended">suspended</option>
                </select>
              </label>
              <label className="flex items-center gap-1"><input type="checkbox" name="founding" defaultChecked={p.founding} className="accent-saffron" /> Founding</label>
              <Submit className="btn-ghost">Save</Submit>
              <Link href={`/p/${p.slug}`} className="link ml-auto">Store</Link>
            </ActionForm>
          {p.status === "approved" && (
            <ActionForm action={setPlan} className="flex flex-wrap items-center gap-2 text-sm">
              <input type="hidden" name="user_id" value={p.user_id} />
              <span className="text-muted">Plan: <b className="text-sand">{p.plan}</b></span>
              {p.plan === "pro"
                ? <button name="plan" value="free" className="btn-ghost px-3 py-1 text-xs">Move to Free</button>
                : <button name="plan" value="pro" className="btn-primary px-3 py-1 text-xs">Activate Pro (paid)</button>}
              <span className="text-xs text-muted">Pro = unlimited uploads, 10% commission (founding keeps their rate).</span>
            </ActionForm>
          )}
          {p.status === "approved" && (
            <ActionForm action={setVerified} className="flex flex-wrap items-center gap-2 text-sm">
              <input type="hidden" name="user_id" value={p.user_id} />
              <input type="hidden" name="verified" value={String(!p.verified)} />
              <button className={p.verified ? "btn-ghost px-3 py-1 text-xs" : "btn-primary px-3 py-1 text-xs"}>
                {p.verified ? "Remove verified badge" : "Give verified badge"}
              </button>
              <span className="text-xs text-muted">For producers you&apos;ve confirmed are real (CNIC on file, consistent original work).</span>
            </ActionForm>
          )}
        </div>
      ))}
    </div>
  );
}
