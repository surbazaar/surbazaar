import Link from "next/link";
import { KIT_TYPES } from "@/components/beat-card";
import { ActionForm } from "@/components/forms";
import { reviewKit } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { date, pkr, publicUrl } from "@/lib/utils";

export const metadata = { title: "Kit review · Admin" };

export default async function AdminKits() {
  const { supabase } = await requireAdmin();
  const { data: kits } = await supabase
    .from("sound_kits")
    .select("*, producer:producer_profiles!sound_kits_producer_id_fkey(stage_name, slug)")
    .eq("status", "pending")
    .order("updated_at")
    .limit(30);
  const paths = (kits ?? []).filter((k) => k.has_file).map((k) => `${k.producer_id}/kits/${k.id}/kit.zip`);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from("masters").createSignedUrls(paths, 3600);
    data?.forEach((d) => d.path && d.signedUrl && signed.set(d.path, d.signedUrl));
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Download the ZIP and spot-check it: real audio files, no samples ripped from commercial packs or songs, sensible file names.</p>
      {!kits?.length && <p className="card p-8 text-center text-muted">No kits waiting 🎉</p>}
      {kits?.map((k) => (
        <div key={k.id} className="card space-y-3 p-5">
          <div className="flex flex-wrap items-baseline gap-3">
            <Link href={`/kits/${k.id}`} className="text-lg font-semibold hover:text-saffron">{k.title}</Link>
            <span className="text-sm text-muted">by {k.producer?.stage_name} · {KIT_TYPES[k.kit_type]} · {pkr(k.price_pkr)} · {date(k.updated_at)}</span>
          </div>
          {k.description && <p className="text-sm text-muted">{k.description}</p>}
          {publicUrl(k.preview_path) && <audio controls preload="none" src={publicUrl(k.preview_path)!} className="w-full" />}
          <div className="text-sm">
            {signed.get(`${k.producer_id}/kits/${k.id}/kit.zip`)
              ? <a href={signed.get(`${k.producer_id}/kits/${k.id}/kit.zip`)} className="link">Download kit ZIP</a>
              : <span className="text-henna">No ZIP uploaded</span>}
          </div>
          <ActionForm action={reviewKit} className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <input type="hidden" name="kit_id" value={k.id} />
            <input name="note" placeholder="Note to producer (required when rejecting)" className="input max-w-md" />
            <button name="decision" value="approve" className="btn-primary">Approve</button>
            <button name="decision" value="reject" className="btn-danger">Reject</button>
          </ActionForm>
        </div>
      ))}
    </div>
  );
}
