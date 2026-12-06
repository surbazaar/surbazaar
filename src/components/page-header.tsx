import Link from "next/link";
import { LogoMark } from "@/components/logo";

/** Big glowing page header used across the site, matching the home hero. */
export function PageHeader({
  eyebrow,
  title,
  accent,
  sub,
  children,
  small = false,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  accent?: string;
  sub?: React.ReactNode;
  children?: React.ReactNode;
  small?: boolean;
}) {
  return (
    <section className={`relative -mx-4 -mt-8 overflow-hidden px-4 ${small ? "pt-10 pb-8" : "pt-14 pb-10 sm:pt-16"}`}>
      <Backdrop />
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0 animate-rise">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h1 className={`h-display mt-3 leading-[1.05] ${small ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl lg:text-6xl"}`}>
            {title}
            {accent && <> <span className="text-gradient">{accent}</span></>}
          </h1>
          {sub && <div className="mt-3 max-w-2xl text-base text-muted">{sub}</div>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2 animate-rise [animation-delay:120ms]">{children}</div>}
      </div>
    </section>
  );
}

export function Backdrop({ strong = false }: { strong?: boolean }) {
  return (
    <>
      <div className={`glow pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_90%_at_70%_0%,black_20%,transparent_80%)] ${strong ? "" : "opacity-80"}`} />
      <div className="ajrak pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_80%_at_70%_0%,black,transparent_75%)]" />
    </>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="eyebrow">
      <span className="flex h-3 items-end gap-[2px]" aria-hidden>
        {[0.5, 1, 0.7].map((h, i) => (
          <span key={i} className="w-[3px] origin-bottom animate-wave rounded-full bg-saffron" style={{ height: `${h * 12}px`, animationDelay: `${i * 0.15}s` }} />
        ))}
      </span>
      {children}
    </span>
  );
}

/** Friendly empty state with the animated logo mark. */
export function EmptyState({
  title,
  children,
  href,
  cta,
}: {
  title: string;
  children?: React.ReactNode;
  href?: string;
  cta?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-dashed border-white/10 bg-white/[0.015] px-6 py-14 text-center">
      <div className="ajrak pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative">
        <LogoMark animated className="mx-auto h-14 w-14 opacity-90 drop-shadow-[0_10px_30px_rgba(255,139,26,0.35)]" />
        <h3 className="h-display mt-5 text-xl">{title}</h3>
        {children && <p className="mx-auto mt-2 max-w-md text-sm text-muted">{children}</p>}
        {href && cta && <Link href={href} className="btn-primary mt-6">{cta}</Link>}
      </div>
    </div>
  );
}

/** Section title used inside pages. */
export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h2 className="h-display text-xl sm:text-2xl">{children}</h2>
      {action}
    </div>
  );
}

/** A number tile for dashboards. */
export function StatTile({ label, value, hint, accent = false }: { label: string; value: React.ReactNode; hint?: React.ReactNode; accent?: boolean }) {
  return (
    <div className={`card relative overflow-hidden p-5 ${accent ? "border-saffron/30" : ""}`}>
      {accent && <div className="glow pointer-events-none absolute inset-0 opacity-70" />}
      <div className="relative">
        <div className="label">{label}</div>
        <div className="h-display mt-1 text-2xl sm:text-3xl">{value}</div>
        {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
      </div>
    </div>
  );
}

/** Full-bleed hero with the artwork blurred behind it (beat, kit, producer pages). */
export function ArtHero({ image, children }: { image: string | null; children: React.ReactNode }) {
  return (
    <section className="relative -mx-4 -mt-8 overflow-hidden px-4 pt-12 pb-12">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-3xl saturate-150" />
      ) : (
        <div className="glow pointer-events-none absolute inset-0" />
      )}
      <div className="ajrak pointer-events-none absolute inset-0 opacity-50" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/30 via-ink/60 to-ink" />
      <div className="relative">{children}</div>
    </section>
  );
}
