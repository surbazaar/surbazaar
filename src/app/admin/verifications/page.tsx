import Link from "next/link";
import { ActionForm } from "@/components/forms";
import { reviewVerification } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { date } from "@/lib/utils";

export const metadata = { title: "Verifications · Admin" };

type Row = {
  user_id: string; status: string; full_name: string; cnic: string; date_of_birth: string; phone: string;
  cnic_front_path: string; cnic_back_path: string; selfie_path: string; guardian_cnic_path: string | null;
  submitted_at: string; reviewed_at: string | null; review_note: string | null;
};

// Loose name match: every word of the shorter name appears in the longer one.
function namesMatch(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  const w = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((x) => x.length > 1);
  const [x, y] = [w(a), w(b)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every((t) => y.includes(t));
}

function ageYears(dob: string) {
  return Math.floor((Date.now() - new Date(dob).getTime()) / 31557600000);
}

export default async function AdminVerifications({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "pending" } = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("seller_verifications").select("*").eq("status", tab === "done" ? "approved" : tab === "rejected" ? "rejected" : "pending")
    .order("submitted_at", { ascending: tab === "pending" }).limit(50);
  const rows = (data ?? []) as Row[];
  const ids = rows.map((r) => r.user_id);
  const [{ data: producers }, { data: priv }, { data: counts }] = await Promise.all([
    ids.length ? supabase.from("producer_profiles").select("user_id, stage_name, slug, created_at, strikes").in("user_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("producer_private").select("user_id, payout_method, payout_account_title, payout_account").in("user_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("beats").select("producer_id").in("producer_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const prod = new Map((producers ?? []).map((p) => [p.user_id, p]));
  const pay = new Map((priv ?? []).map((p) => [p.user_id, p]));
  const beatCount = (id: string) => (counts ?? []).filter((c) => c.producer_id === id).length;

  const paths = rows.flatMap((r) => [r.cnic_front_path, r.cnic_back_path, r.selfie_path, r.guardian_cnic_path].filter(Boolean) as string[]);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: s } = await supabase.storage.from("kyc").createSignedUrls(paths, 900);
    s?.forEach((x) => x.path && x.signedUrl && signed.set(x.path, x.signedUrl));
  }

  return (
    <div className="space-y-5">
      <div className="flex gap-2 text-sm">
        {[["pending", "Waiting"], ["done", "Verified"], ["rejected", "Sent back"]].map(([t, l]) => (
          <Link key={t} href={`/admin/verifications?tab=${t}`} className={tab === t ? "btn-primary" : "btn-ghost"}>{l}</Link>
        ))}
      </div>
      <p className="text-sm text-muted">
        Check: the name, CNIC number and photo on the card match the form; the selfie is the same person holding the same card;
        the payout account title matches the CNIC name. Links expire in 15 minutes.
      </p>
      {!rows.length && <p className="rounded-3xl border border-dashed border-white/10 p-10 text-center text-muted">Nothing here.</p>}
      {rows.map((r) => {
        const p = prod.get(r.user_id);
        const pv = pay.get(r.user_id);
        const match = namesMatch(r.full_name, pv?.payout_account_title);
        const years = ageYears(r.date_of_birth);
        return (
          <div key={r.user_id} className="card space-y-4 p-5">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-lg font-bold">{r.full_name}</span>
              {p && <Link href={`/p/${p.slug}`} className="text-sm text-muted hover:text-saffron">@{p.stage_name}</Link>}
              <span className="text-xs text-muted">submitted {date(r.submitted_at)} · seller since {p ? date(p.created_at) : "?"} · {beatCount(r.user_id)} uploads · {p?.strikes ?? 0} strikes</span>
            </div>
            <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              <div><dt className="inline text-muted">CNIC: </dt><dd className="inline font-mono">{r.cnic}</dd></div>
              <div><dt className="inline text-muted">Date of birth: </dt><dd className="inline">{date(r.date_of_birth)} ({years} yrs){years < 18 && <b className="text-saffron"> — minor, check guardian CNIC</b>}</dd></div>
              <div><dt className="inline text-muted">Phone: </dt><dd className="inline font-mono">{r.phone}</dd></div>
              <div>
                <dt className="inline text-muted">Payout: </dt>
                <dd className="inline">{pv?.payout_account ? `${pv.payout_method} · ${pv.payout_account_title ?? "—"} · ${pv.payout_account}` : "not added yet"}{" "}
                  {match === true && <span className="badge border-teal/50 text-teal">name matches</span>}
                  {match === false && <span className="badge border-henna/60 text-henna">name differs</span>}
                </dd>
              </div>
            </dl>
            <div className="grid gap-3 sm:grid-cols-4">
              {([["CNIC front", r.cnic_front_path], ["CNIC back", r.cnic_back_path], ["Selfie with CNIC", r.selfie_path], ["Guardian CNIC", r.guardian_cnic_path]] as const)
                .filter(([, path]) => path).map(([label, path]) => (
                  <a key={label} href={signed.get(path!) ?? "#"} target="_blank" rel="noreferrer" className="group block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={signed.get(path!)} alt={label} className="aspect-[4/3] w-full rounded-xl border border-white/10 object-cover group-hover:border-saffron" />
                    <span className="mt-1 block text-xs text-muted">{label} ↗</span>
                  </a>
                ))}
            </div>
            {r.status === "pending" ? (
              <ActionForm action={reviewVerification} className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-4">
                <input type="hidden" name="user_id" value={r.user_id} />
                <button name="decision" value="approve" className="btn-primary">Approve</button>
                <input name="note" placeholder="If sending back: what to fix (shown to seller)" className="input max-w-md flex-1" />
                <button name="decision" value="reject" className="btn-danger">Send back</button>
              </ActionForm>
            ) : (
              <p className="border-t border-white/[0.07] pt-3 text-sm text-muted">
                {r.status === "approved" ? "Verified" : "Sent back"} {r.reviewed_at && date(r.reviewed_at)}{r.review_note && ` — ${r.review_note}`}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
