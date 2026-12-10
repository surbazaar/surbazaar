import Link from "next/link";
import type { FileCheck } from "@/components/file-status";
import { KIT_TYPES } from "@/components/beat-card";
import { ActionForm } from "@/components/forms";
import { reviewKit } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { date, pkr, publicUrl } from "@/lib/utils";

export const metadata = { title: "Kits · Admin" };

export default async function AdminKits() {
  const { supabase } = await requireAdmin();
  const { data: kits } = await supabase
    .from("sound_kits")
    .select("*, producer:producer_profiles!sound_kits_producer_id_fkey(stage_name, slug)")
    .in("status", ["approved", "rejected"])
    .order("created_at", { ascending: false })
    .limit(40);
  const paths = (kits ?? []).filter((k) => k.has_file).map((k) => `${k.producer_id}/kits/${k.id}/kit.zip`);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from("masters").createSignedUrls(paths, 3600);
    data?.forEach((d) => d.path && d.signedUrl && signed.set(d.path, d.signedUrl));
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Kits go live instantly. Spot-check new ones: real audio files, no samples ripped from commercial packs or songs. Take down anything that breaks the rules.</p>
      {!kits?.length && <p className="rounded-3xl border border-dashed border-white/10 bg-white/[0.015] p-10 text-center text-muted">No kits uploaded yet.</p>}
      {kits?.map((k) => (
        <div key={k.id} className="card space-y-3 p-5">
          <div className="flex flex-wrap items-baseline gap-3">
            <Link href={`/kits/${k.id}`} className="text-lg font-semibold hover:text-saffron">{k.title}</Link>
            <span className="text-sm text-muted">by {k.producer?.stage_name} · {KIT_TYPES[k.kit_type]} · {pkr(k.price_pkr)} · uploaded {date(k.created_at)}</span>
            {k.status === "rejected" && <span className="badge border-henna/60 text-henna">taken down</span>}
            {k.has_file && (() => {
              const c = (k.file_checks as Record<string, FileCheck> | null)?.kit;
              if (!c) return <span className="badge">ZIP not checked yet</span>;
              return (
                <span title={[...c.issues, ...c.warnings].join("\n") || "No problems"}
                  className={`badge ${!c.ok ? "border-henna/60 text-henna" : c.warnings.length ? "border-saffron/50 text-saffron" : "border-teal/50 text-teal"}`}>
                  ZIP {!c.ok ? `✗ ${c.issues[0]}` : c.warnings.length ? `! ${c.warnings[0]}` : `✓ ${c.info.files ?? ""} files`}
                </span>
              );
            })()}
          </div>
          {k.description && <p className="text-sm text-muted">{k.description}</p>}
          {publicUrl(k.preview_path) && <audio controls preload="none" src={publicUrl(k.preview_path)!} className="w-full" />}
          <div className="text-sm">
            {signed.get(`${k.producer_id}/kits/${k.id}/kit.zip`)
              ? <a href={signed.get(`${k.producer_id}/kits/${k.id}/kit.zip`)} className="link">Download kit ZIP</a>
              : <span className="text-henna">No ZIP uploaded</span>}
          </div>
          <ActionForm action={reviewKit} className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-3">
            <input type="hidden" name="kit_id" value={k.id} />
            {k.status === "rejected" ? (
              <>
                {k.review_note && <span className="text-sm text-muted">Reason: {k.review_note}</span>}
                <button name="decision" value="approve" className="btn-ghost">Restore</button>
              </>
            ) : (
              <>
                <input name="note" placeholder="Reason (shown to the producer)" className="input max-w-md" />
                <button name="decision" value="reject" className="btn-danger">Take down</button>
              </>
            )}
          </ActionForm>
        </div>
      ))}
    </div>
  );
}
