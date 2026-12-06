"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pill tab bar that highlights the current section. */
export function SubNav({ links, exact = [] }: { links: [string, string][]; exact?: string[] }) {
  const path = usePathname();
  return (
    <nav className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <div className="inline-flex gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
        {links.map(([href, label]) => {
          const on = exact.includes(href) ? path === href : path === href || path.startsWith(href + "/");
          return (
            <Link key={href} href={href}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition ${on ? "bg-saffron text-ink shadow-[0_6px_20px_-6px_rgb(255_139_26/0.7)]" : "text-muted hover:bg-white/5 hover:text-sand"}`}>
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
