import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/page-header";
import { date } from "@/lib/utils";

export const metadata = { title: "Messages" };

type Conv = { id: string; other_name: string; other_slug: string | null; last_body: string | null; last_at: string; unread: number };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await requireUser("/messages");
  const { data } = await supabase.rpc("my_conversations");
  const convs = (data ?? []) as Conv[];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Inbox" title="Your" accent="messages" sub="Custom beats, exclusives and collabs — talk to producers directly." />
      <div className="mx-auto max-w-3xl space-y-6">
      {error && <p className="card border-henna/50 p-4 text-sm text-henna">{error}</p>}
      {!convs.length ? (
        <EmptyState title="No conversations yet" href="/musicians" cta="Find musicians">
          Open a producer&apos;s page or a beat and tap Message to ask about a custom beat, an exclusive or a collab.
        </EmptyState>
      ) : (
        <div className="card divide-y divide-white/[0.06] overflow-hidden">
          {convs.map((c) => (
            <Link key={c.id} href={`/messages/${c.id}`} className="flex items-center gap-4 p-4 transition hover:bg-white/[0.03]">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ffb15c] to-saffron font-bold text-ink">
                {c.other_name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`truncate ${c.unread ? "font-bold" : "font-semibold"}`}>{c.other_name}</span>
                  <span className="shrink-0 text-xs text-muted">{date(c.last_at)}</span>
                </div>
                <p className={`truncate text-sm ${c.unread ? "text-sand" : "text-muted"}`}>{c.last_body ?? "No messages yet"}</p>
              </div>
              {c.unread > 0 && <span className="rounded-full bg-saffron px-2 text-xs font-bold text-ink">{c.unread}</span>}
            </Link>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
