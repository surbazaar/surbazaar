import { PageHeader } from "@/components/page-header";
import { LICENCE_ORDER, LICENCES } from "@/lib/constants";
import { pkr } from "@/lib/utils";

export const metadata = { title: "Licence types" };

export default function LicencesPage() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Clear rights" title="Licence" accent="types"
        sub="Every beat on SurBazaar is sold under one of these standard licences. Your licence PDF lists the exact terms, your name and a code anyone can verify." />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {LICENCE_ORDER.map((t) => {
          const l = LICENCES[t];
          return (
            <div key={t} className={`card card-hover relative overflow-hidden p-7 ${t === "exclusive" ? "border-saffron/50" : ""}`}>
              {t === "exclusive" && <div className="glow pointer-events-none absolute inset-0 opacity-60" />}
              <div className="relative">
              <h2 className="h-display text-2xl">{l.name}</h2>
              <p className="mt-2 text-sm font-semibold text-saffron">
                {t === "free" ? "Free" : `Up to ${pkr(l.range[1])}`} · {l.files}
              </p>
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">
                {l.terms.map((x) => <li key={x}>{x.replace("{producer}", "Producer")}</li>)}
              </ul>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-sm text-muted">
        These are the standard terms. Producers can set their own stream, music-video and radio limits for Basic and Premium
        (within fixed ranges) and their publishing share (up to 50%). Each beat page shows that producer&apos;s exact terms,
        and your licence PDF freezes the terms you bought — later changes never affect it.
      </p>
      <p className="text-xs text-muted">
        These are summary terms for the MVP and should be reviewed by a lawyer before public launch.
      </p>
    </div>
  );
}
