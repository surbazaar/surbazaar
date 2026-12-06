import Link from "next/link";
import { KIT_TYPES } from "@/components/beat-card";
import { StatusBadge } from "@/components/status";
import { requireProducer } from "@/lib/auth";
import { date, pkr } from "@/lib/utils";

export const metadata = { title: "Sound kits" };

export default async function StudioKitsPage() {
  const { supabase, user } = await requireProducer();
  const { data: kits } = await supabase.from("sound_kits").select("id, title, kit_type, price_pkr, status, plays, review_note, created_at").eq("producer_id", user.id).order("created_at", { ascending: false });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h-display text-3xl sm:text-4xl">Your sound kits</h1>
        <Link href="/studio/kits/new" className="btn-primary">Upload kit</Link>
      </div>
      {kits?.length ? (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Title</th><th>Type</th><th>Price</th><th>Plays</th><th>Status</th><th>Uploaded</th></tr></thead>
            <tbody>
              {kits.map((k) => (
                <tr key={k.id}>
                  <td>
                    <Link href={`/studio/kits/${k.id}`} className="link">{k.title}</Link>
                    {k.review_note && <div className="text-xs text-muted">Taken down: {k.review_note}</div>}
                  </td>
                  <td>{KIT_TYPES[k.kit_type]}</td>
                  <td>{pkr(k.price_pkr)}</td>
                  <td>{k.plays}</td>
                  <td><StatusBadge status={k.status} /></td>
                  <td className="text-muted">{date(k.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-3xl border border-dashed border-white/10 bg-white/[0.015] p-10 text-center text-muted">No kits yet. Drum kits, loop packs and presets sell well alongside beats.</p>
      )}
    </div>
  );
}
