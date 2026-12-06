import Link from "next/link";
import { requireProducer } from "@/lib/auth";
import { money } from "@/lib/utils";

export const metadata = { title: "Analytics" };

type Day = { day: string; plays: number; sales: number; earnings: number };
type A = { days: number; daily: Day[]; followers: number; likes: number; plays_total: number; top: { id: string; title: string; plays: number; likes: number; sales: number }[] | null };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = [7, 30, 90].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const { supabase } = await requireProducer();
  const { data } = await supabase.rpc("producer_analytics", { p_days: days });
  const a = data as A;
  const daily = a?.daily ?? [];
  const sum = (k: keyof Day) => daily.reduce((s, d) => s + Number(d[k]), 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h-display text-3xl sm:text-4xl">Analytics</h1>
        <div className="flex gap-2 text-sm">
          {[7, 30, 90].map((d) => (
            <Link key={d} href={`/studio/analytics?days=${d}`} className={d === days ? "btn-primary" : "btn-ghost"}>{d} days</Link>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label={`Plays (${days}d)`} value={sum("plays").toLocaleString()} />
        <Stat label={`Sales (${days}d)`} value={sum("sales").toLocaleString()} />
        <Stat label={`Earnings (${days}d)`} value={money(sum("earnings"))} />
        <Stat label="Followers" value={(a?.followers ?? 0).toLocaleString()} />
        <Stat label="Likes on your tracks" value={(a?.likes ?? 0).toLocaleString()} />
      </div>
      <Chart title="Plays per day" daily={daily} k="plays" />
      <Chart title="Earnings per day (PKR)" daily={daily} k="earnings" />
      <div>
        <h2 className="h-display text-2xl">Top tracks</h2>
        <div className="card mt-3 overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Track</th><th>Plays</th><th>Likes</th><th>Sales</th></tr></thead>
            <tbody>
              {(a?.top ?? []).map((t) => (
                <tr key={t.id}>
                  <td><Link href={`/beats/${t.id}`} className="link">{t.title}</Link></td>
                  <td>{t.plays}</td><td>{t.likes}</td><td>{t.sales}</td>
                </tr>
              ))}
              {!a?.top?.length && <tr><td colSpan={4} className="text-center text-muted">No live tracks yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs tracking-wide text-muted uppercase">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

/** Simple bar chart drawn as SVG — one bar per day. */
function Chart({ title, daily, k }: { title: string; daily: Day[]; k: "plays" | "earnings" }) {
  const max = Math.max(1, ...daily.map((d) => Number(d[k])));
  const W = 900, H = 180, pad = 24;
  const bw = (W - pad * 2) / Math.max(daily.length, 1);
  return (
    <div className="card p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-xs text-muted">max {k === "earnings" ? money(max) : max}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 24}`} className="mt-3 w-full" role="img" aria-label={title}>
        <line x1={pad} x2={W - pad} y1={H} y2={H} stroke="#33291f" />
        {daily.map((d, i) => {
          const v = Number(d[k]);
          const h = (v / max) * (H - 10);
          return (
            <g key={d.day}>
              <rect x={pad + i * bw + bw * 0.15} y={H - h} width={bw * 0.7} height={Math.max(h, v ? 2 : 0)} rx={2} fill="#f2a531">
                <title>{`${d.day}: ${k === "earnings" ? money(v) : v}`}</title>
              </rect>
              {(i === 0 || i === daily.length - 1 || i % Math.ceil(daily.length / 6) === 0) && (
                <text x={pad + i * bw + bw / 2} y={H + 16} textAnchor="middle" fontSize="11" fill="#a6987f">
                  {new Date(d.day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
