"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/forms";
import { errMsg } from "@/lib/utils";

async function me(next: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, user: data.user };
}

/** Opens (or reuses) a conversation with another user and goes to it. */
export async function messageUser(fd: FormData) {
  const other = String(fd.get("user_id"));
  const { supabase } = await me("/messages");
  const { data, error } = await supabase.rpc("start_conversation", { p_other: other });
  if (error) redirect(`/messages?error=${encodeURIComponent(errMsg(error))}`);
  redirect(`/messages/${data}`);
}

export async function sendMessage(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const conv = String(fd.get("conversation_id"));
  const { supabase, user } = await me(`/messages/${conv}`);
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return { error: "Write a message first." };
  if (body.length > 4000) return { error: "Message is too long (max 4,000 characters)." };
  const { error } = await supabase.from("messages").insert({ conversation_id: conv, sender_id: user.id, body });
  if (error) return { error: errMsg(error) };
  revalidatePath(`/messages/${conv}`);
  revalidatePath("/messages");
  return null;
}

export async function markNotificationsRead(): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("mark_notifications_read");
}
