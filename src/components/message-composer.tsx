"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { FormAction } from "./forms";

export function MessageComposer({ action, conversationId }: { action: FormAction; conversationId: string }) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const sent = useRef(0);

  useEffect(() => {
    // A null state after a submit means the message went through: clear the box.
    if (state === null && sent.current > 0) ref.current?.reset();
  }, [state]);

  return (
    <form
      ref={ref}
      action={(fd) => {
        sent.current += 1;
        return formAction(fd);
      }}
      className="flex items-end gap-2 border-t border-line p-3"
    >
      <input type="hidden" name="conversation_id" value={conversationId} />
      <textarea
        name="body"
        rows={2}
        required
        maxLength={4000}
        placeholder="Write a message…"
        className="input flex-1 resize-none"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <SendButton />
      {state?.error && <p className="text-sm text-henna">{state.error}</p>}
    </form>
  );
}

function SendButton() {
  const { pending } = useFormStatus();
  return <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send"}</button>;
}
