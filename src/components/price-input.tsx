"use client";

import { useState } from "react";

export const MIN_PRICE = 100;

/** Whole-rupee price box: digits only, never negative, never above the licence cap. */
export function PriceInput({ name, max, initial }: { name: string; max: number; initial?: number | null }) {
  const [value, setValue] = useState(initial && initial > 0 ? String(Math.min(initial, max)) : "");
  const [capped, setCapped] = useState(false);
  const n = Number(value || 0);

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 7);
    if (Number(digits) > max) {
      setValue(String(max));
      setCapped(true);
    } else {
      setValue(digits);
      setCapped(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label className="flex w-36 items-center rounded-xl border border-white/10 bg-white/[0.03] px-3 focus-within:border-saffron">
          <span className="text-xs font-semibold text-muted">PKR</span>
          <input
            name={name} value={value} onChange={onChange} inputMode="numeric" autoComplete="off" placeholder="0"
            aria-label={`Price, up to PKR ${max.toLocaleString()}`}
            className="w-full min-w-0 bg-transparent py-2.5 pl-2 text-right font-semibold outline-none placeholder:text-muted/50"
          />
        </label>
        <span className="w-24 text-xs text-muted">max {max.toLocaleString()}</span>
      </div>
      {capped ? <span className="text-xs text-saffron">The most you can charge is PKR {max.toLocaleString()}.</span>
        : n > 0 && n < MIN_PRICE ? <span className="text-xs text-saffron">Minimum price is PKR {MIN_PRICE}.</span> : null}
    </div>
  );
}
