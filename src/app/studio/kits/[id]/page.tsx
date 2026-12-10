import Link from "next/link";
import { notFound } from "next/navigation";
import { KIT_TYPES } from "@/components/beat-card";
import { ActionForm, Submit } from "@/components/forms";
import { FileStatus, type FileCheck } from "@/components/file-status";
import { StatusBadge } from "@/components/status";
import { removeKit, updateKit } from "@/app/actions/producer";
import { requireProducer } from "@/lib/auth";
import { GENRES } from "@/lib/constants";

export const metadata = { title: "Edit kit" };

export default async function EditKitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await requireProducer();
  const { data: kit } = await supabase.from("sound_kits").select("*").eq("id", id).eq("producer_id", user.id).maybeSingle();
  if (!kit) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h-display text-3xl sm:text-4xl">{kit.title}</h1>
        <StatusBadge status={kit.status} />
        <Link href={`/kits/${kit.id}`} className="link text-sm">View page</Link>
      </div>
      {kit.review_note && <p className="card p-4 text-sm text-saffron">Taken down by SurBazaar: {kit.review_note}</p>}
      {kit.status !== "removed" && (
        <FileStatus kind="kit" id={kit.id} checks={kit.file_checks as Record<string, FileCheck> | null} checkedAt={kit.files_checked_at}
          slots={[{ key: "kit", label: "Kit (ZIP)", ext: "zip", mime: "application/zip", kind: "zip", has: kit.has_file, path: `${user.id}/kits/${kit.id}/kit.zip`, hint: "All sounds, MIDI and presets in one ZIP. No installers or other archives inside." }]} />
      )}
      <ActionForm action={updateKit} className="card space-y-4 p-6">
        <input type="hidden" name="kit_id" value={kit.id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="title">Kit name</label>
            <input id="title" name="title" required defaultValue={kit.title} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="kit_type">Type</label>
            <select id="kit_type" name="kit_type" defaultValue={kit.kit_type} className="input">
              {Object.entries(KIT_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="genre">Genre</label>
            <select id="genre" name="genre" defaultValue={kit.genre ?? ""} className="input">
              <option value="">—</option>
              {GENRES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="price_pkr">Price (PKR)</label>
            <input id="price_pkr" name="price_pkr" type="number" min={0} step={50} defaultValue={kit.price_pkr} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="tags">Tags</label>
            <input id="tags" name="tags" defaultValue={kit.tags?.join(", ")} className="input" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="description">What&apos;s inside</label>
          <textarea id="description" name="description" rows={4} defaultValue={kit.description ?? ""} className="input" />
        </div>
        <Submit>Save changes</Submit>
      </ActionForm>
      {kit.status !== "removed" && (
        <form action={removeKit} className="text-right">
          <input type="hidden" name="kit_id" value={kit.id} />
          <button className="btn-danger">Take this kit down</button>
        </form>
      )}
    </div>
  );
}
