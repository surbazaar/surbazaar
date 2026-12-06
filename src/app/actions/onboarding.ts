"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type OnboardingInput = {
  intent: "buy" | "sell" | "both" | null;
  genres: string[];
  tags: string[];
  follow: string[];
  next: string;
};

/** Saves choices (or the skip), follows the picked creators, then sends the user on. */
export async function finishOnboarding(input: OnboardingInput): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Please sign in again." };

  const { error } = await supabase.rpc("save_onboarding", {
    p_intent: input.intent,
    p_genres: input.genres.slice(0, 30),
    p_tags: input.tags.slice(0, 50),
  });
  if (error) return { error: error.message };

  const follow = [...new Set(input.follow)].filter((id) => id !== data.user!.id).slice(0, 100);
  if (follow.length) {
    const { error: fErr } = await supabase
      .from("follows")
      .upsert(follow.map((producer_id) => ({ follower_id: data.user!.id, producer_id })), { onConflict: "follower_id,producer_id", ignoreDuplicates: true });
    if (fErr) return { error: fErr.message };
  }

  const next = input.next.startsWith("/") && !input.next.startsWith("//") ? input.next : "/";
  if (input.intent === "sell") redirect(next !== "/" ? next : "/sell");
  redirect(next !== "/" ? next : "/feed?welcome=1");
}
