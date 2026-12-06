import { BEAT_SELECT, type BeatRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
import { EmptyState, PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Liked tracks" };

export default async function LikesPage() {
  const { supabase, user } = await requireUser("/likes");
  const { data: likes } = await supabase.from("likes").select("beat_id, created_at").eq("user_id", user.id).order("created_at", { ascending: false });
  const ids = (likes ?? []).map((l) => l.beat_id);
  const { data } = ids.length
    ? await supabase.from("beats").select(BEAT_SELECT).in("id", ids).in("status", ["approved", "sold_exclusive"])
    : { data: [] };
  const byId = new Map(((data ?? []) as unknown as BeatRow[]).map((b) => [b.id, b]));
  const beats = ids.map((id) => byId.get(id)).filter(Boolean) as BeatRow[];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Your library" title="Liked" accent="tracks" sub={`${beats.length} saved ${beats.length === 1 ? "track" : "tracks"}.`} />
      {beats.length ? (
        <TrackList beats={beats} likedIds={ids} userId={user.id} />
      ) : (
        <EmptyState title="No liked tracks yet" href="/beats" cta="Browse tracks">Tap the heart on any track to save it here.</EmptyState>
      )}
    </div>
  );
}
