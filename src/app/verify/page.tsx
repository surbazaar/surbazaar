import Link from "next/link";
import { LICENCES, type LicenceType } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import { date } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";

export const metadata = { title: "Verify a licence" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  let result: { licence_code: string; licence_type: LicenceType | null; item_kind: string; beat_title: string; producer_name: string; licensee: string; issued_at: string; valid: boolean; exclusive_sold_at: string | null; credit: string | null } | null = null;
  if (code) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("verify_licence", { p_code: code });
    result = data?.[0] ?? null;
  }
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Licence check" title="Verify a" accent="licence"
        sub="Got a copyright claim or working with an artist? Enter the 12-character code printed on a SurBazaar licence." />
      <div className="mx-auto max-w-xl space-y-6">
      <form className="flex items-center gap-2 rounded-full border border-white/10 bg-panel/80 p-1.5 focus-within:border-saffron">
        <input name="code" defaultValue={code} required placeholder="e.g. 4405ADD5AD20" className="min-w-0 flex-1 bg-transparent px-4 py-2.5 font-mono uppercase outline-none placeholder:text-muted/60" />
        <button className="btn-primary px-6 py-3">Check</button>
      </form>
      {code && !result && <div className="card p-5 text-henna">No licence found with that code.</div>}
      {result && (
        <div className={`card p-6 ${result.valid ? "border-teal/60" : "border-henna/60"}`}>
          <p className={`text-sm font-bold ${result.valid ? "text-teal" : "text-henna"}`}>
            {result.valid ? "VALID LICENCE" : "REVOKED (order refunded)"}
          </p>
          <dl className="mt-4 grid grid-cols-[120px_1fr] gap-y-2 text-sm">
            <dt className="text-muted">{result.item_kind === "kit" ? "Sound kit" : "Beat"}</dt><dd>{result.beat_title}</dd>
            <dt className="text-muted">Producer</dt><dd>{result.producer_name}</dd>
            <dt className="text-muted">Licensee</dt><dd>{result.licensee}</dd>
            <dt className="text-muted">Licence</dt><dd>{result.licence_type ? LICENCES[result.licence_type].name : "Sound kit (royalty-free)"}</dd>
            <dt className="text-muted">Issued</dt><dd>{date(result.issued_at)}</dd>
            {result.credit && <><dt className="text-muted">Credit</dt><dd>{result.credit}</dd></>}
            <dt className="text-muted">Code</dt><dd className="font-mono">{result.licence_code}</dd>
          </dl>
          {result.valid && result.exclusive_sold_at && (
            <p className="mt-4 rounded-lg border border-saffron/30 bg-saffron/[0.06] p-3 text-sm">
              The exclusive rights to this beat were sold on {date(result.exclusive_sold_at)}. This licence was issued before that and stays valid under its terms.
            </p>
          )}
          <Link href="/licences" className="link mt-4 inline-block text-sm">What this licence allows</Link>
        </div>
      )}
      </div>
    </div>
  );
}
