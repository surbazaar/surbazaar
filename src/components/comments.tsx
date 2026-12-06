import Link from "next/link";
import { deleteComment, postComment } from "@/app/actions/shop";
import { Avatar } from "@/components/avatar";
import { ActionForm, Submit } from "@/components/forms";

export type CommentRow = {
  id: string; parent_id: string | null; body: string; created_at: string; user_id: string;
  author: string; avatar_path: string | null; slug: string | null; verified: boolean; is_producer: boolean;
};

function ago(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  const units: [number, string][] = [[31536000, "year"], [2592000, "month"], [86400, "day"], [3600, "hour"], [60, "minute"]];
  for (const [n, u] of units) if (s >= n) { const v = Math.floor(s / n); return `${v} ${u}${v > 1 ? "s" : ""} ago`; }
  return "just now";
}

export function Comments({ beatId, comments, userId, canModerate, signInHref }: {
  beatId: string; comments: CommentRow[]; userId: string | null; canModerate: boolean; signInHref: string;
}) {
  const top = comments.filter((c) => !c.parent_id);
  const replies = (id: string) => comments.filter((c) => c.parent_id === id).reverse();
  return (
    <section className="card p-6">
      <h2 className="text-xl font-bold">Comments <span className="text-base font-normal text-muted">({comments.length})</span></h2>
      {userId ? (
        <ActionForm action={postComment} className="mt-5 flex items-start gap-3">
          <input type="hidden" name="beat_id" value={beatId} />
          <span className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-muted">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </span>
          <textarea name="body" required maxLength={1000} rows={1} placeholder="Share your thoughts…"
            className="min-h-10 flex-1 resize-y border-b border-white/15 bg-transparent px-1 py-2 text-sm outline-none placeholder:text-muted/70 focus:border-saffron" />
          <Submit className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-saffron text-ink transition hover:scale-105 disabled:opacity-50">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-label="Post comment"><path d="M3 20 21 12 3 4v6l12 2-12 2z" /></svg>
          </Submit>
        </ActionForm>
      ) : (
        <p className="mt-4 text-sm text-muted"><Link href={signInHref} className="link">Sign in</Link> to join the conversation.</p>
      )}

      <div className="mt-6 space-y-6">
        {!top.length && <p className="text-sm text-muted">No comments yet. Be the first to say something nice.</p>}
        {top.map((c) => (
          <div key={c.id}>
            <CommentItem c={c} beatId={beatId} canDelete={c.user_id === userId || canModerate} />
            <div className="mt-3 ml-12 space-y-4 border-l border-white/[0.07] pl-4">
              {replies(c.id).map((r) => <CommentItem key={r.id} c={r} beatId={beatId} canDelete={r.user_id === userId || canModerate} />)}
              {userId && (
                <details className="group">
                  <summary className="cursor-pointer list-none text-xs font-semibold text-muted hover:text-sand">Reply</summary>
                  <ActionForm action={postComment} className="mt-2 flex gap-2">
                    <input type="hidden" name="beat_id" value={beatId} />
                    <input type="hidden" name="parent_id" value={c.id} />
                    <input name="body" required maxLength={1000} placeholder={`Reply to ${c.author}…`} className="input py-2" />
                    <Submit className="btn-ghost">Reply</Submit>
                  </ActionForm>
                </details>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CommentItem({ c, beatId, canDelete }: { c: CommentRow; beatId: string; canDelete: boolean }) {
  const name = (
    <span className="flex items-center gap-1 text-sm font-bold">
      {c.author}
      {c.verified && <span className="text-saffron" title="Verified">✓</span>}
      {c.is_producer && <span className="badge border-saffron/50 px-1.5 py-0 text-[9px] text-saffron">PRODUCER</span>}
    </span>
  );
  return (
    <div className="flex gap-3">
      <Avatar path={c.avatar_path} name={c.author} className="h-9 w-9 shrink-0 text-sm" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {c.slug ? <Link href={`/p/${c.slug}`} className="hover:text-saffron">{name}</Link> : name}
          <span className="text-xs text-muted">{ago(c.created_at)}</span>
        </div>
        <p className="mt-1 text-sm break-words whitespace-pre-line">{c.body}</p>
        {canDelete && (
          <form action={deleteComment} className="mt-1">
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="beat_id" value={beatId} />
            <button className="text-xs text-muted hover:text-henna">Delete</button>
          </form>
        )}
      </div>
    </div>
  );
}
