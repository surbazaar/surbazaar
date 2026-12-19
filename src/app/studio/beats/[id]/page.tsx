import Link from "next/link";
import { notFound } from "next/navigation";
import { BeatFields } from "@/components/beat-fields";
import { ActionForm, Submit } from "@/components/forms";
import { FileStatus, type FileCheck } from "@/components/file-status";
import { StatusBadge } from "@/components/status";
import { removeBeat, updateBeat } from "@/app/actions/producer";
import { requireProducer } from "@/lib/auth";

export const metadata = { title: "Edit beat" };

export default async function EditBeatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireProducer();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: beat } = await supabase.from("beats").select("*, beat_licences(*)").eq("id", id).eq("producer_id", user.id).maybeSingle();
  if (!beat) notFound();
  const frozen = beat.status === "sold_exclusive";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h-display text-3xl sm:text-4xl">{beat.title}</h1>
        <StatusBadge status={beat.status} />
        <Link href={`/beats/${beat.id}`} className="link text-sm">View page</Link>
      </div>
      {beat.review_note && (
        <p className="card p-4 text-sm text-saffron">
          {beat.review_note.startsWith("Hidden:") ? beat.review_note.replace(/^Hidden: /, "Not on sale yet: ") : `Taken down by SurBazaar: ${beat.review_note}`}
        </p>
      )}
      {!frozen && beat.status !== "removed" && (
        <FileStatus kind="beat" id={beat.id} checks={beat.file_checks as Record<string, FileCheck> | null} checkedAt={beat.files_checked_at}
          slots={[
            { key: "mp3", label: "Untagged MP3", ext: "mp3", mime: "audio/mpeg", kind: "audio", has: beat.has_mp3, path: `${user.id}/${beat.id}/master.mp3`, hint: "Same beat as the preview, no voice tag, 320 kbps." },
            { key: "wav", label: "Untagged WAV", ext: "wav", mime: "audio/wav", kind: "audio", has: beat.has_wav, path: `${user.id}/${beat.id}/master.wav`, hint: "Exported straight from your DAW, 44.1 kHz or higher." },
            { key: "stems", label: "Stems (ZIP)", ext: "zip", mime: "application/zip", kind: "zip", has: beat.has_stems, path: `${user.id}/${beat.id}/stems.zip`, hint: "Each track as its own WAV, all in one ZIP." },
          ]} />
      )}
      {frozen ? (
        <p className="card p-6 text-muted">This beat was sold exclusively and can no longer be edited.</p>
      ) : (
        <>
          <ActionForm action={updateBeat} className="card space-y-6 p-6">
            <input type="hidden" name="beat_id" value={beat.id} />
            <BeatFields d={{ ...beat, licences: beat.beat_licences }} />
            <Submit>Save changes</Submit>
          </ActionForm>
          {beat.status !== "removed" && (
            <form action={removeBeat} className="text-right">
              <input type="hidden" name="beat_id" value={beat.id} />
              <button className="btn-danger">Take this beat down</button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
