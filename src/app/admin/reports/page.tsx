import Link from "next/link";
import { ActionForm } from "@/components/forms";
import { reportAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { REPORT_REASONS } from "@/lib/constants";
import { date } from "@/lib/utils";

export const metadata = { title: "Reports · Admin" };

export default async function AdminReports() {
  const { supabase } = await requireAdmin();
  const { data: reports } = await supabase
    .from("reports")
    .select("*, beat:beats(id, title, status, producer:producer_profiles!beats_producer_id_fkey(stage_name)), kit:sound_kits(id, title, status)")
    .eq("status", "open")
    .order("created_at");

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">For file problems: download the buyer&apos;s files from the beat&apos;s admin view, check them, and refund from Admin → Orders if they can&apos;t be fixed. Target: respond within 48 hours. Take the beat down while you investigate serious copyright claims.</p>
      {!reports?.length && <p className="rounded-3xl border border-dashed border-white/10 bg-white/[0.015] p-10 text-center text-muted">No open reports.</p>}
      {reports?.map((r) => (
        <div key={r.id} className="card space-y-2 p-5">
          <div className="flex flex-wrap items-baseline gap-3">
            {r.beat ? (
              <>
                <Link href={`/beats/${r.beat.id}`} className="font-semibold hover:text-saffron">{r.beat.title}</Link>
                <span className="text-sm text-muted">by {r.beat.producer?.stage_name} · beat is {r.beat.status}</span>
              </>
            ) : r.kit ? (
              <>
                <Link href={`/kits/${r.kit.id}`} className="font-semibold hover:text-saffron">{r.kit.title}</Link>
                <span className="text-sm text-muted">sound kit · {r.kit.status}</span>
              </>
            ) : <span className="text-muted">Item deleted</span>}
          </div>
          <p className="text-sm"><b className="text-henna">{r.reason === "bad_files" ? "Buyer: problem with purchased files" : REPORT_REASONS.find((x) => x.value === r.reason)?.label}</b> — reported {date(r.created_at)} by {r.reporter_email ?? "anonymous"}</p>
          {r.details && <p className="whitespace-pre-line text-sm text-muted">{r.details}</p>}
          <ActionForm action={reportAction} className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-3 text-sm">
            <input type="hidden" name="report_id" value={r.id} />
            <input type="hidden" name="beat_id" value={r.beat?.id ?? ""} />
            <input name="note" placeholder="Note" className="input max-w-xs" />
            <label className="flex items-center gap-1"><input type="checkbox" name="takedown" className="accent-saffron" /> Take beat down</label>
            <button name="status" value="resolved" className="btn-primary">Resolve</button>
            <button name="status" value="dismissed" className="btn-ghost">Dismiss</button>
          </ActionForm>
        </div>
      ))}
    </div>
  );
}
