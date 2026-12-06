import type { LicenceType } from "@/lib/constants";

export type UsageIcon = "mic" | "stream" | "video" | "live" | "radio" | "own";

/** Licence wording as built by the database (`licence_terms`), and frozen on each sale. */
export type LicenceTerms = {
  type: LicenceType | "kit";
  name: string;
  files: string;
  credit: string | null;
  publishing_pct: number;
  params: { streams?: number; videos?: number; paid_shows?: boolean; radio?: number };
  usage: { icon: UsageIcon; text: string }[];
  terms: string[];
  prior_licences?: number;
};

export type ProducerTerms = Partial<Record<LicenceType, LicenceTerms>>;

export const STREAM_OPTIONS = {
  basic: [10000, 25000, 50000, 100000, 250000],
  premium: [250000, 500000, 1000000, 2000000],
} as const;
