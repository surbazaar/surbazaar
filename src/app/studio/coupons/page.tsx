import { ActionForm, Submit } from "@/components/forms";
import { createCoupon, deleteCoupon, toggleCoupon } from "@/app/actions/producer";
import { requireProducer } from "@/lib/auth";
import { date } from "@/lib/utils";

export const metadata = { title: "Discount codes" };

export default async function CouponsPage() {
  const { supabase, user } = await requireProducer();
  const { data: coupons } = await supabase.from("coupons").select("*").eq("producer_id", user.id).order("created_at", { ascending: false });

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
      <ActionForm action={createCoupon} className="card h-fit space-y-4 p-6">
        <h2 className="font-semibold">New discount code</h2>
        <p className="text-sm text-muted">Buyers enter it in their cart. It only discounts <b className="text-sand">your</b> items.</p>
        <div>
          <label className="label" htmlFor="code">Code</label>
          <input id="code" name="code" required placeholder="EID25" maxLength={20} className="input font-mono uppercase" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="percent_off">% off</label>
            <input id="percent_off" name="percent_off" type="number" min={5} max={90} defaultValue={20} required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="applies_to">Applies to</label>
            <select id="applies_to" name="applies_to" className="input">
              <option value="all">Everything</option>
              <option value="beats">Beats only</option>
              <option value="kits">Kits only</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="max_uses">Max uses</label>
            <input id="max_uses" name="max_uses" type="number" min={1} placeholder="Unlimited" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="expires_at">Expires</label>
            <input id="expires_at" name="expires_at" type="date" className="input" />
          </div>
        </div>
        <Submit>Create code</Submit>
      </ActionForm>

      <div>
        <h2 className="h-display text-2xl">Your codes</h2>
        <div className="card mt-3 overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Code</th><th>Off</th><th>On</th><th>Used</th><th>Expires</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {coupons?.map((c) => {
                const expired = c.expires_at && new Date(c.expires_at) < new Date();
                const used = c.max_uses && c.uses >= c.max_uses;
                return (
                  <tr key={c.id}>
                    <td className="font-mono font-semibold">{c.code}</td>
                    <td>{c.percent_off}%</td>
                    <td className="text-muted">{c.applies_to === "all" ? "All" : c.applies_to}</td>
                    <td>{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
                    <td className="text-muted">{c.expires_at ? date(c.expires_at) : "Never"}</td>
                    <td>
                      <span className={`badge ${c.active && !expired && !used ? "border-teal/60 text-teal" : ""}`}>
                        {!c.active ? "paused" : expired ? "expired" : used ? "used up" : "active"}
                      </span>
                    </td>
                    <td className="flex gap-2">
                      <form action={toggleCoupon}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="active" value={String(!c.active)} />
                        <button className="text-xs text-muted hover:text-sand">{c.active ? "Pause" : "Resume"}</button>
                      </form>
                      <form action={deleteCoupon}>
                        <input type="hidden" name="id" value={c.id} />
                        <button className="text-xs text-muted hover:text-henna">Delete</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {!coupons?.length && <tr><td colSpan={7} className="text-center text-muted">No codes yet. Try one for Eid, 14 August or a new release.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
