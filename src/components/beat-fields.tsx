import { PriceInput } from "@/components/price-input";
import { GENRES, INSTRUMENTS, KEYS, LICENCE_ORDER, LICENCES, MOODS, type LicenceType } from "@/lib/constants";

export type BeatDefaults = {
  title?: string; description?: string | null; genre?: string; moods?: string[]; instruments?: string[];
  tags?: string[]; bpm?: number | null; musical_key?: string | null; ai_generated?: boolean; ai_tool?: string | null; exclusive_free_confirmed_at?: string | null;
  licences?: { licence_type: LicenceType; price_pkr: number; enabled: boolean }[];
};

/** Metadata + licence fields shared by upload and edit forms. */
export function BeatFields({ d = {} }: { d?: BeatDefaults }) {
  const lic = (t: LicenceType) => d.licences?.find((l) => l.licence_type === t);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="title">Title</label>
          <input id="title" name="title" required maxLength={100} defaultValue={d.title} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="genre">Genre</label>
          <select id="genre" name="genre" required defaultValue={d.genre ?? ""} className="input">
            <option value="" disabled>Choose…</option>
            {GENRES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="bpm">BPM</label>
            <input id="bpm" name="bpm" type="number" min={0} max={300} defaultValue={d.bpm ?? ""} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="musical_key">Key</label>
            <select id="musical_key" name="musical_key" defaultValue={d.musical_key ?? ""} className="input">
              <option value="">—</option>
              {KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
        </div>
      </div>
      <Chips name="moods" label="Moods" options={MOODS} selected={d.moods} />
      <Chips name="instruments" label="Instruments" options={INSTRUMENTS} selected={d.instruments} other="instruments_other" />
      <div>
        <label className="label" htmlFor="tags">Tags (comma separated)</label>
        <input id="tags" name="tags" defaultValue={d.tags?.join(", ")} placeholder="desi trap, talha anjum type beat, dhol" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="description">Description</label>
        <textarea id="description" name="description" rows={4} maxLength={2000} defaultValue={d.description ?? ""} className="input" placeholder="The vibe, what it fits (drill, qawwali flip, reels…), BPM notes, credits. Shown on the beat page." />
      </div>
      <fieldset className="space-y-3 rounded-xl border border-line p-4 text-sm">
        <legend className="px-1 font-semibold text-sand">Did you use AI to make this beat?</legend>
        <div className="flex flex-wrap gap-2">
          {[["no", "No, I made it myself"], ["yes", "Yes, fully or partly"]].map(([v, label]) => (
            <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2 has-[:checked]:border-saffron has-[:checked]:bg-saffron/[0.07]">
              <input type="radio" name="ai_use" value={v} required
                defaultChecked={d.title !== undefined ? (v === "yes") === !!d.ai_generated : undefined} className="accent-saffron" />
              {label}
            </label>
          ))}
        </div>
        <div className="ai-tool hidden">
          <input name="ai_tool" defaultValue={d.ai_tool ?? ""} placeholder="Which tool? e.g. Suno, Udio" className="input max-w-sm" />
          <p className="mt-1 text-xs text-muted">Only list it if that tool&apos;s plan lets you sell the music commercially. Buyers see an &ldquo;AI-assisted&rdquo; label.</p>
        </div>
      </fieldset>

      <div>
        <span className="label">Licences & prices (PKR)</span>
        <div className="space-y-2">
          {LICENCE_ORDER.map((t) => {
            const l = lic(t);
            const info = LICENCES[t];
            return (
              <div key={t} className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3">
                <label className="flex min-w-48 flex-1 items-center gap-2 text-sm">
                  <input type="checkbox" name={`lic_${t}`} defaultChecked={l ? l.enabled : t !== "exclusive" && t !== "free"} className="accent-saffron" />
                  <span>
                    <b>{info.name}</b> <span className="text-muted">· {info.files}</span>
                  </span>
                </label>
                {t !== "free" ? (
                  <PriceInput name={`price_${t}`} max={info.range[1]} initial={l?.price_pkr} />
                ) : (
                  <span className="text-xs text-muted">Tagged preview, credit required</span>
                )}
              </div>
            );
          })}
        </div>
        <label className="excl-decl mt-3 hidden items-start gap-2 rounded-xl border border-saffron/40 bg-saffron/[0.06] p-3 text-sm">
          <input type="checkbox" name="exclusive_free" defaultChecked={!!d.exclusive_free_confirmed_at} className="mt-1 accent-saffron" />
          <span>I have <b className="text-sand">not sold an exclusive licence for this beat anywhere else</b> (BeatStars, YouTube, Instagram, directly to an artist). If it sells exclusively here, I&apos;ll take it down everywhere else.</span>
        </label>
      </div>
    </>
  );
}

function Chips({ name, label, options, selected = [], other }: {
  name: string; label: string; options: readonly string[]; selected?: string[]; other?: string;
}) {
  // Values not in the list (typed earlier under "Other") are shown in the Other box.
  const custom = selected.filter((s) => !options.includes(s));
  const chip = "cursor-pointer rounded-full border border-line px-3 py-1 text-xs text-muted has-[:checked]:border-saffron has-[:checked]:text-saffron";
  return (
    <div className="group/chips">
      <span className="label">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o} className={chip}>
            <input type="checkbox" name={name} value={o} defaultChecked={selected.includes(o)} className="sr-only" />
            {o}
          </label>
        ))}
        {other && (
          <label className={chip}>
            <input type="checkbox" id={`${other}_toggle`} defaultChecked={custom.length > 0} className="peer sr-only" />
            + Other
          </label>
        )}
      </div>
      {other && (
        <input
          name={other}
          defaultValue={custom.join(", ")}
          placeholder="Type other instruments, separated by commas (e.g. Rabab solo, Tumbaknaer)"
          className="input mt-2 hidden group-has-[#instruments_other_toggle:checked]/chips:block"
        />
      )}
    </div>
  );
}
