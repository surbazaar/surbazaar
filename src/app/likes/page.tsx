import Link from "next/link";
import { BEAT_SELECT, type BeatRow } from "@/components/beat-card";
import { TrackList } from "@/components/track-list";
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
      <h1 className="h-display text-4xl">Liked tracks</h1>
      {beats.length ? (
        <TrackList beats={beats} likedIds={ids} userId={user.id} />
      ) : (
        <div className="card p-10 text-center text-muted">
          Tap the heart on any track to save it here. <Link href="/beats" className="link">Browse tracks</Link>
        </div>
      )}
    </div>
  );
}
