import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { FollowButton } from "@/components/social";

export type ProducerHeaderData = {
  user_id: string; stage_name: string; city: string | null; verified: boolean | null; plan: string | null;
  founding: boolean | null; avatar_path: string | null;
};

/** Producer store header: banner, avatar, name, stats and follow. Stacks and centres on phones. */
export function ProducerHeader({ p, banner, followers, tracks, plays, userId, following }: {
  p: ProducerHeaderData; banner: string | null; followers: number; tracks: number; plays: number;
  userId: string | null; following: boolean;
}) {
  return (
      <div className="relative -mx-4 -mt-8">
        <div className="relative h-56 overflow-hidden sm:h-72">
          {banner ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              <div className="glow absolute inset-0" />
              <div className="ajrak absolute inset-0" />
              <div className="absolute inset-x-0 bottom-10 flex h-24 items-end justify-center gap-1.5 opacity-40">
                {Array.from({ length: 48 }, (_, i) => (
                  <span key={i} className="w-1.5 origin-bottom animate-wave rounded-full bg-saffron" style={{ height: `${20 + ((i * 37) % 80)}%`, animationDelay: `${(i % 12) * 0.1}s` }} />
                ))}
              </div>
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink" />
        </div>
        <div className="relative mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 text-center sm:flex-row sm:items-end sm:gap-6 sm:text-left">
          <Avatar path={p.avatar_path} name={p.stage_name} className="-mt-20 h-28 w-28 shrink-0 text-4xl shadow-[0_20px_60px_-10px_rgb(0_0_0/0.9)] ring-4 ring-ink sm:h-36 sm:w-36 sm:text-5xl" />
          <div className="w-full min-w-0 flex-1 animate-rise">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="h-display max-w-full text-3xl break-words sm:text-5xl">{p.stage_name}</h1>
              {p.verified && <span className="badge border-teal/60 text-teal">✓ Verified</span>}
              {p.plan === "pro" && <span className="badge border-saffron/50 text-saffron">PRO</span>}
              {p.founding && <span className="badge border-teal/50 text-teal">Founding producer</span>}
            </div>
            <p className="mt-1 text-sm text-muted">{p.city ?? "Pakistan"}</p>
            <div className="mt-3 flex justify-center gap-6 text-sm sm:justify-start">
              {[[followers ?? 0, "followers"], [tracks, "tracks"], [plays, "plays"]].map(([n, l]) => (
                <span key={l as string} className="flex flex-col items-center sm:flex-row sm:items-baseline sm:gap-1">
                  <b className="h-display text-lg text-sand">{Number(n).toLocaleString()}</b>
                  <span className="text-xs text-muted sm:text-sm">{l}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="flex w-full justify-center gap-2 sm:w-auto">
            <FollowButton producerId={p.user_id} userId={userId} following={following} />
            {userId === p.user_id && <Link href="/studio/profile" className="btn-ghost">Edit profile</Link>}
          </div>
        </div>
      </div>
  );
}
