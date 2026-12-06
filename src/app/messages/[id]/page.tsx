import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageComposer } from "@/components/message-composer";
import { sendMessage } from "@/app/actions/social";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Conversation" };

type Conv = { id: string; other_id: string; other_name: string; other_slug: string | null };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await requireUser(`/messages/${id}`);
  const { data: list } = await supabase.rpc("my_conversations");
  const conv = ((list ?? []) as Conv[]).find((c) => c.id === id);
  if (!conv) notFound();
  await supabase.rpc("mark_conversation_read", { p_conv: id });
  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true })
    .limit(500);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex items-center gap-4">
        <Link href="/messages" aria-label="Back to messages" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 text-muted hover:border-saffron hover:text-saffron">←</Link>
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ffb15c] to-saffron text-lg font-bold text-ink">{conv.other_name.charAt(0).toUpperCase()}</div>
        <div className="min-w-0">
          <h1 className="h-display truncate text-2xl">{conv.other_name}</h1>
          {conv.other_slug && <Link href={`/p/${conv.other_slug}`} className="link text-sm">View store</Link>}
        </div>
      </div>
      <div className="card flex min-h-[60vh] flex-col overflow-hidden">
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
          {!messages?.length && <p className="m-auto text-sm text-muted">Say salam 👋 — ask about pricing, a custom beat or a collab.</p>}
          {messages?.map((m) => {
            const mine = m.sender_id === user.id;
            return (
              <div key={m.id} className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${mine ? "self-end rounded-br-md bg-gradient-to-br from-[#ffa44a] to-saffron text-ink" : "self-start rounded-bl-md border border-white/[0.06] bg-white/[0.05]"}`}>
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className={`mt-1 text-[10px] ${mine ? "text-ink/60" : "text-muted"}`}>
                  {new Date(m.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" })}
                </p>
              </div>
            );
          })}
        </div>
        <MessageComposer action={sendMessage} conversationId={id} />
      </div>
      <p className="text-xs text-muted">For your safety, keep payments on SurBazaar so you get a licence and buyer protection.</p>
    </div>
  );
}
