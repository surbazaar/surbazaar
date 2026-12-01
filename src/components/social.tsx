"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Heart toggle for a beat. `userId` null → sends the visitor to sign in. */
export function LikeButton({ beatId, userId, liked: initial, count: initialCount, compact }: {
  beatId: string; userId: string | null; liked: boolean; count?: number; compact?: boolean;
}) {
  const [liked, setLiked] = useState(initial);
  const [count, setCount] = useState(initialCount ?? 0);
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();

  const onClick = () => {
    if (!userId) return router.push(`/login?next=${encodeURIComponent(path)}`);
    const next = !liked;
    setLiked(next);
    setCount((c) => c + (next ? 1 : -1));
    start(async () => {
      const sb = createClient();
      const { error } = next
        ? await sb.from("likes").insert({ user_id: userId, beat_id: beatId })
        : await sb.from("likes").delete().eq("user_id", userId).eq("beat_id", beatId);
      if (error && !error.message.includes("duplicate")) {
        setLiked(!next);
        setCount((c) => c + (next ? -1 : 1));
      }
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-pressed={liked}
      aria-label={liked ? "Unlike" : "Like"}
      className={`inline-flex items-center gap-1 rounded-full text-sm transition ${compact ? "p-1.5" : "border border-line px-3 py-1.5"} ${liked ? "text-henna" : "text-muted hover:text-sand"}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
        <path d="M12 21s-7.5-4.6-9.5-9.2C1 8 3.4 4.5 7 4.5c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.6 0 6 3.5 4.5 7.3C19.5 16.4 12 21 12 21Z" />
      </svg>
      {!compact && <span>{count}</span>}
    </button>
  );
}

export function FollowButton({ producerId, userId, following: initial, followers: initialCount, small }: {
  producerId: string; userId: string | null; following: boolean; followers?: number; small?: boolean;
}) {
  const [following, setFollowing] = useState(initial);
  const [count, setCount] = useState(initialCount ?? 0);
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();

  if (userId === producerId) return null;

  const onClick = () => {
    if (!userId) return router.push(`/login?next=${encodeURIComponent(path)}`);
    const next = !following;
    setFollowing(next);
    setCount((c) => c + (next ? 1 : -1));
    start(async () => {
      const sb = createClient();
      const { error } = next
        ? await sb.from("follows").insert({ follower_id: userId, producer_id: producerId })
        : await sb.from("follows").delete().eq("follower_id", userId).eq("producer_id", producerId);
      if (error && !error.message.includes("duplicate")) {
        setFollowing(!next);
        setCount((c) => c + (next ? -1 : 1));
      } else router.refresh();
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className={`${following ? "btn-ghost" : "btn-primary"} ${small ? "px-3 py-1 text-xs" : ""}`}
    >
      {following ? "Following" : "Follow"}
      {initialCount !== undefined && !small && <span className="opacity-70">· {count}</span>}
    </button>
  );
}
