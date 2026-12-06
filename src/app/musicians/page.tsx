import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { FollowButton } from "@/components/social";
import { EmptyState, PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Musicians" };

type Musician = { user_id: string; slug: string; stage_name: string; city: string | null; avatar_path: string | null; founding: boolean; plan: string; verified: boolean; followers: number; beats: number };

export default async function MusiciansPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, user } = await getSession();
  const [{ data }, { data: mine }] = await Promise.all([
    supabase.rpc("musicians", { p_q: q ?? null, p_limit: 120 }),
    user ? supabase.from("follows").select("producer_id").eq("follower_id", user.id) : Promise.resolve({ data: [] as { producer_id: string }[] }),
  ]);
  const list = (data ?? []) as Musician[];
  const following = new Set((mine ?? []).map((f) => f.producer_id));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Community" title="Meet the" accent="musicians" sub="Producers from Karachi to Peshawar. Follow them to get their new drops in your feed.">
        <form className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="Search by name or city" className="input w-64" />
          <button className="btn-primary">Search</button>
        </form>
      </PageHeader>
      {!list.length ? (
        <EmptyState title="No musicians found" href="/sell" cta="Start selling">Try another name or city — or be the first producer here.</EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {list.map((m) => (
            <div key={m.user_id} className="card card-hover group relative flex flex-col items-center overflow-hidden p-5 text-center">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-saffron/15 to-transparent opacity-0 transition group-hover:opacity-100" />
              <Link href={`/p/${m.slug}`}>
                <Avatar path={m.avatar_path} name={m.stage_name} className="relative h-24 w-24 text-3xl ring-2 ring-white/10 transition group-hover:ring-saffron" />
              </Link>
              <Link href={`/p/${m.slug}`} className="mt-3 max-w-full truncate font-semibold hover:text-saffron">{m.stage_name}</Link>
              <div className="text-xs text-muted">{m.city ?? "Pakistan"}</div>
              <div className="mt-1 flex flex-wrap justify-center gap-1">
                {m.verified && <span className="badge border-teal/60 text-teal">✓ Verified</span>}
                {m.plan === "pro" && <span className="badge border-saffron/50 text-saffron">PRO</span>}
                {m.founding && <span className="badge border-teal/50 text-teal">Founding</span>}
              </div>
              <div className="mt-2 text-xs text-muted">{m.followers} followers · {m.beats} tracks</div>
              <div className="mt-3">
                <FollowButton producerId={m.user_id} userId={user?.id ?? null} following={following.has(m.user_id)} small />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
