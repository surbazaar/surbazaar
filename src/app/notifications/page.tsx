import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth";
import { date } from "@/lib/utils";
import { MarkRead } from "./mark-read";

export const metadata = { title: "Notifications" };

type Note = { id: string; kind: string; title: string; body: string | null; href: string | null; created_at: string; read_at: string | null };

export default async function NotificationsPage() {
  const { supabase } = await requireUser("/notifications");
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const notes = (data ?? []) as Note[];
  const unread = notes.some((n) => !n.read_at);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Updates" title="Your" accent="notifications" sub="Licence updates, exclusive sales and other news about your purchases and beats." />
      {unread && <MarkRead />}
      {notes.length === 0 ? (
        <EmptyState title="Nothing yet" href="/feed" cta="Browse beats">We&apos;ll let you know when something changes with your licences or beats.</EmptyState>
      ) : (
        <ul className="mx-auto max-w-3xl space-y-3">
          {notes.map((n) => (
            <li key={n.id} className={`card p-5 ${n.read_at ? "" : "border-saffron/50"}`}>
              <div className="flex items-start gap-3">
                {!n.read_at && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-saffron" aria-label="New" />}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{n.title}</div>
                  {n.body && <p className="mt-1 text-sm text-muted">{n.body}</p>}
                  <div className="mt-2 flex items-center gap-4 text-xs text-muted">
                    <span>{date(n.created_at)}</span>
                    {n.href && <Link href={n.href} className="font-semibold text-saffron hover:underline">Open →</Link>}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
