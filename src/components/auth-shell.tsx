import { LogoMark } from "@/components/logo";
import { Backdrop, Eyebrow } from "@/components/page-header";

/** Split-screen frame for sign in / sign up / reset. */
export function AuthShell({ eyebrow, title, accent, sub, children }: { eyebrow: string; title: string; accent?: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="relative -mx-4 -mt-8 overflow-hidden px-4 py-12 sm:py-16">
      <Backdrop strong />
      <div className="relative mx-auto grid max-w-5xl items-center gap-12 lg:grid-cols-2">
        <div className="hidden animate-rise lg:block">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="h-display mt-4 text-5xl leading-[1.05]">
            {title}{accent && <> <span className="text-gradient">{accent}</span></>}
          </h1>
          {sub && <p className="mt-5 max-w-md text-lg text-muted">{sub}</p>}
          <ul className="mt-8 space-y-3 text-sm text-muted">
            {["Pay in PKR — bank, Raast, JazzCash or Easypaisa", "Licence PDF with every purchase", "Producers keep up to 90% of every sale"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-saffron/15 text-saffron">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3"><path d="m5 12 5 5L20 7" /></svg>
                </span>
                {t}
              </li>
            ))}
          </ul>
          <LogoMark animated className="mt-12 h-20 w-20 opacity-90 drop-shadow-[0_20px_50px_rgba(255,139,26,0.4)]" />
        </div>
        <div className="mx-auto w-full max-w-md animate-rise [animation-delay:100ms]">
          <div className="mb-6 lg:hidden">
            <Eyebrow>{eyebrow}</Eyebrow>
            <h1 className="h-display mt-3 text-4xl">{title}{accent && <> <span className="text-gradient">{accent}</span></>}</h1>
            {sub && <p className="mt-2 text-sm text-muted">{sub}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
