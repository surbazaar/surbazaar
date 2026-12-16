import { TrackOnMount } from "@/components/track-on-mount";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { GENRES } from "@/lib/constants";
import { publicUrl } from "@/lib/utils";
import { Onboarding, type Creator, type GenreOption } from "./onboarding";

export const metadata = { title: "Welcome" };

// Popular search tags for the picker, mixed with the tags producers actually use.
const STARTER_TAGS = [
  "desi drill", "punjabi", "sufi", "dhol", "tabla", "sitar", "flute", "harmonium", "rubab", "bhangra",
  "qawwali", "ghazal", "lofi", "sad", "romantic", "dark", "energetic", "chill", "melodic", "emotional",
  "guitar", "piano", "808", "uk drill", "trap", "boom bap", "rnb", "afrobeat", "pop", "freestyle",
  "talha anjum type beat", "young stunners type beat", "sidhu moose wala type beat", "karan aujla type beat",
  "ap dhillon type beat", "seedhe maut type beat", "divine type beat", "hasan raheem type beat",
  "kaifi khalil type beat", "faris shafi type beat", "drake type beat", "travis scott type beat", "central cee type beat",
];

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string; edit?: string }> }) {
  const { next = "/", edit } = await searchParams;
  const { supabase, user, profile } = await requireUser("/onboarding");
  const { data: me } = await supabase.from("profiles").select("intent, fav_genres, fav_tags, onboarded_at").eq("id", user.id).single();
  if (me?.onboarded_at && !edit) redirect("/feed");

  const [{ data: beats }, { data: tagRows }, { data: people }, { data: mine }] = await Promise.all([
    supabase.from("beats").select("id, title, genre, preview_path, artwork_path, plays, producer:producer_profiles!beats_producer_id_fkey(stage_name)")
      .eq("status", "approved").not("preview_path", "is", null).order("plays", { ascending: false }).limit(300),
    supabase.rpc("popular_tags", { p_limit: 40 }),
    supabase.rpc("musicians", { p_limit: 60 }),
    supabase.from("follows").select("producer_id").eq("follower_id", user.id),
  ]);

  // One real beat per genre when we have one, otherwise our generated sample loop.
  const best = new Map<string, NonNullable<typeof beats>[number]>();
  for (const b of beats ?? []) if (!best.has(b.genre)) best.set(b.genre, b);
  const genres: GenreOption[] = GENRES.map((g) => {
    const b = best.get(g.value);
    const src = b ? publicUrl(b.preview_path) : null;
    return src
      ? { value: g.value, label: g.label, src, sampleTitle: b!.title, sampleBy: (b!.producer as unknown as { stage_name: string } | null)?.stage_name ?? "", real: true, beatId: b!.id }
      : { value: g.value, label: g.label, src: `/samples/${g.value}.mp3`, sampleTitle: `${g.label} sample loop`, sampleBy: "SurBazaar", real: false };
  });

  const tags = [...new Set([...((tagRows ?? []) as { tag: string }[]).map((t) => t.tag), ...STARTER_TAGS])].slice(0, 70);
  const creators: Creator[] = ((people ?? []) as Creator[]).filter((c) => c.user_id !== user.id);

  return (
    <>
    {!edit && <TrackOnMount event="sign_up" once={`signup:${profile.id}`} />}
    <Onboarding
      name={profile.display_name?.split(" ")[0] || ""}
      next={next}
      genres={genres}
      tags={tags}
      creators={creators}
      initial={{
        intent: (me?.intent as "buy" | "sell" | "both" | null) ?? null,
        genres: me?.fav_genres ?? [],
        tags: me?.fav_tags ?? [],
        follow: (mine ?? []).map((f) => f.producer_id),
      }}
    />
    </>
  );
}
