import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { date } from "@/lib/utils";

export const metadata = { title: "Messages" };

type Conv = { id: string; other_name: string; other_slug: string | null; last_body: string | null; last_at: string; unread: number };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await requireUser("/messages");
  const { data } = await supabase.rpc("my_conversations");
  const convs = (data ?? []) as Conv[];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="h-display text-4xl">Messages</h1>
      {error && <p className="card border-henna/50 p-4 text-sm text-henna">{error}</p>}
      {!convs.length ? (
        <div className="card p-10 text-center text-muted">
          No conversations yet. Open a producer&apos;s page or a beat and tap <b className="text-sand">Message</b> to ask
          about a custom beat, an exclusive or a collab.
          <div className="mt-4"><Link href="/musicians" className="btn-primary">Find musicians</Link></div>
        </div>
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {convs.map((c) => (
            <Link key={c.id} href={`/messages/${c.id}`} className="flex items-center gap-4 p-4 hover:bg-panel-2">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-saffron font-bold text-ink">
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
  );
}
