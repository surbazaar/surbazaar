import Link from "next/link";

/** The SurBazaar bag-with-soundwave mark, drawn as SVG so it stays sharp at any size. */
export function LogoMark({ className = "h-8 w-8", animated = false }: { className?: string; animated?: boolean }) {
  const bars = [
    { x: 33.5, y: 112, h: 40 },
    { x: 57.5, y: 88, h: 80 },
    { x: 83.5, y: 76, h: 110 },
    { x: 109.5, y: 100, h: 62 },
    { x: 133.5, y: 108, h: 42 },
  ];
  return (
    <svg viewBox="0 0 182 202" className={className} aria-hidden="true">
      <defs>
        <mask id={animated ? "sb-mask-anim" : "sb-mask"}>
          <rect width="182" height="202" fill="white" />
          {bars.map((b, i) => {
            // Animate size around each bar's centre with SVG attributes (CSS transforms inside masks
            // are unreliable in some browsers and made the bars jump out of the bag).
            const cy = b.y + b.h / 2, lo = b.h * 0.35;
            return (
              <rect key={i} x={b.x} y={b.y} width="15" height={b.h} rx="7.5" fill="black">
                {animated && (
                  <>
                    <animate attributeName="height" dur="1.2s" begin={`${i * 0.12}s`} repeatCount="indefinite" calcMode="spline"
                      keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" values={`${lo};${b.h};${lo}`} />
                    <animate attributeName="y" dur="1.2s" begin={`${i * 0.12}s`} repeatCount="indefinite" calcMode="spline"
                      keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" values={`${cy - lo / 2};${b.y};${cy - lo / 2}`} />
                  </>
                )}
              </rect>
            );
          })}
        </mask>
      </defs>
      <path d="M55 64 V43.5 A36 36 0 0 1 127 43.5 V64" fill="none" stroke="#FF8B1A" strokeWidth="15" strokeLinecap="round" />
      <path
        mask={`url(#${animated ? "sb-mask-anim" : "sb-mask"})`}
        fill="#FF8B1A"
        d="M18 58 H164 Q172 58 173 66 L182 193 Q182 202 173 202 H9 Q0 202 0 193 L9 66 Q10 58 18 58 Z"
      />
    </svg>
  );
}

export function Logo({ tagline = false }: { tagline?: boolean }) {
  return (
    <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label="SurBazaar home">
      <LogoMark className="h-8 w-8 transition group-hover:scale-105" />
      <span className="leading-none">
        <span className="block font-[family-name:var(--font-display)] text-xl font-extrabold tracking-tight">
          Sur<span className="text-saffron">Bazaar</span>
        </span>
        {tagline && <span className="mt-1 block text-[9px] font-semibold tracking-[0.3em] text-muted">DESI BEATS MARKETPLACE</span>}
      </span>
    </Link>
  );
}
