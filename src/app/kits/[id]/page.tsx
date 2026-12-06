import Link from "next/link";
import { notFound } from "next/navigation";
import { Artwork, KIT_TYPES } from "@/components/beat-card";
import { ActionForm, Submit } from "@/components/forms";
import { TrackPlayButton } from "@/components/player";
import { FollowButton } from "@/components/social";
import { addKitToCart } from "@/app/actions/shop";
import { messageUser } from "@/app/actions/social";
import { getSession } from "@/lib/auth";
import { date, pkr, publicUrl } from "@/lib/utils";
import { ArtHero, Eyebrow } from "@/components/page-header";

export default async function KitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await getSession();
  const { data: kit } = await supabase
    .from("sound_kits")
    .select("*, producer:producer_profiles!sound_kits_producer_id_fkey(user_id, stage_name, slug, city)")
    .eq("id", id)
    .maybeSingle();
  if (!kit) notFound();
  const [{ count: followers }, mine, owned] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("producer_id", kit.producer_id),
    user ? supabase.from("follows").select("producer_id").eq("follower_id", user.id).eq("producer_id", kit.producer_id).maybeSingle() : Promise.resolve({ data: null }),
    user ? supabase.from("order_items").select("id, order:orders!inner(id, status, buyer_id)").eq("kit_id", id).eq("order.buyer_id", user.id).eq("order.status", "paid").limit(1) : Promise.resolve({ data: [] }),
  ]);
  const src = publicUrl(kit.preview_path);
  const isOwner = user?.id === kit.producer_id;
  const live = kit.status === "approved";
  const boughtOrder = (owned.data?.[0] as unknown as { order: { id: string } } | undefined)?.order.id;

  return (
    <div className="space-y-8">
      {!live && <div className="card border-saffron/40 p-4 text-sm text-saffron">Status: {kit.status}. Only you can see this page.</div>}
      <ArtHero image={publicUrl(kit.artwork_path)}>
      <div className="grid gap-8 md:grid-cols-[320px_1fr]">
        <div className="relative h-fit animate-rise">
          <Artwork path={kit.artwork_path} title={kit.title} className="rounded-3xl shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)] ring-1 ring-white/10" />
          {src && (
            <div className="absolute right-3 bottom-3">
              <TrackPlayButton size="lg" track={{ id: kit.id, title: kit.title, producer: kit.producer.stage_name, src, artwork: publicUrl(kit.artwork_path), kind: "kit" }} />
            </div>
          )}
        </div>
        <div className="space-y-5 animate-rise [animation-delay:100ms]">
          <Eyebrow>{KIT_TYPES[kit.kit_type] ?? "Sound kit"} · Royalty-free</Eyebrow>
          <h1 className="h-display text-4xl leading-[1.05] break-words sm:text-5xl lg:text-6xl">{kit.title}</h1>
          <p className="text-lg text-muted">by <Link href={`/p/${kit.producer.slug}`} className="link">{kit.producer.stage_name}</Link>{kit.producer.city && ` · ${kit.producer.city}`}</p>
          <div className="flex flex-wrap items-center gap-2">
            <FollowButton producerId={kit.producer_id} userId={user?.id ?? null} following={!!mine.data} followers={followers ?? 0} />
            {user && !isOwner && (
              <form action={messageUser}>
                <input type="hidden" name="user_id" value={kit.producer_id} />
                <button className="btn-ghost">Message</button>
              </form>
            )}
            <span className="text-xs text-muted">{kit.plays} plays · added {date(kit.published_at ?? kit.created_at)}</span>
          </div>
          {kit.description && <p className="max-w-2xl whitespace-pre-line text-sm text-muted">{kit.description}</p>}
          {kit.tags?.length > 0 && <div className="flex flex-wrap gap-2 text-xs">{kit.tags.map((t: string) => <Link key={t} href={`/kits?q=${encodeURIComponent(t)}`} className="text-muted hover:text-saffron">#{t}</Link>)}</div>}

          {live && !isOwner && (
            <div className="card relative max-w-md space-y-4 overflow-hidden border-saffron/30 p-6">
              <div className="glow pointer-events-none absolute inset-0 opacity-60" />
              <div className="relative flex items-baseline justify-between">
                <span className="text-sm text-muted">Royalty-free licence · ZIP download</span>
                <span className="h-display text-3xl text-saffron">{kit.price_pkr ? pkr(kit.price_pkr) : "Free"}</span>
              </div>
              {boughtOrder ? (
                <Link href={`/orders/${boughtOrder}`} className="btn-primary relative w-full py-3">You own this — download</Link>
              ) : (
                <ActionForm action={addKitToCart} className="relative">
                  <input type="hidden" name="kit_id" value={kit.id} />
                  <Submit className="btn-primary w-full py-3 text-base">{kit.price_pkr ? "Add to cart" : "Get it free"}</Submit>
                </ActionForm>
              )}
              <p className="relative text-xs text-muted">
                Use these sounds in your own music, including commercial releases. You may not resell or share the
                sounds themselves as a kit.
              </p>
            </div>
          )}
          {isOwner && <p className="card p-4 text-sm">This is your kit. <Link href={`/studio/kits/${kit.id}`} className="link">Edit it</Link>.</p>}
        </div>
      </div>
      </ArtHero>
    </div>
  );
}
