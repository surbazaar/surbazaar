export const GENRES = [
  { value: "desi-hiphop", label: "Desi Hip-Hop" },
  { value: "trap", label: "Trap" },
  { value: "drill", label: "Drill" },
  { value: "boom-bap", label: "Boom Bap" },
  { value: "punjabi", label: "Punjabi" },
  { value: "sufi-fusion", label: "Sufi Fusion" },
  { value: "qawwali-inspired", label: "Qawwali-inspired" },
  { value: "sindhi", label: "Sindhi" },
  { value: "pashto", label: "Pashto" },
  { value: "rnb", label: "R&B" },
  { value: "lofi", label: "Lo-fi" },
  { value: "pop", label: "Pop" },
  { value: "afrobeat", label: "Afrobeat" },
  { value: "cinematic", label: "Cinematic / Background" },
  { value: "other", label: "Other" },
] as const;

export const MOODS = [
  "Dark", "Energetic", "Romantic", "Sad", "Chill", "Aggressive", "Uplifting", "Spiritual", "Festive", "Epic",
] as const;

export const INSTRUMENTS = [
  // South Asian
  "Tabla", "Dhol", "Dholak", "Sitar", "Rubab", "Harmonium", "Flute (Bansuri)", "Sarangi", "Tumbi", "Santoor",
  "Shehnai", "Algoza", "Chimta", "Matka", "Tanpura", "Sarod", "Daf", "Ektara", "Benju",
  // Melodic & band
  "Piano", "Rhodes / Keys", "Organ", "Acoustic guitar", "Electric guitar", "Bass guitar", "Violin", "Cello",
  "Strings", "Flute", "Saxophone", "Trumpet", "Brass", "Oud", "Kalimba", "Bells",
  // Electronic & production
  "808", "Synth", "Pads", "Plucks", "Arp", "Drums", "Percussion", "Hi-hats", "Claps",
  // Voice
  "Vocal chops", "Male vocals", "Female vocals", "Choir", "Humming",
] as const;

/** Highest price a producer may set for each licence (PKR). Also enforced in the database. */
export const PRICE_CAPS = { basic: 1000, premium: 3000, unlimited: 5000, exclusive: 6000 } as const;

export const KEYS = [
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
].flatMap((n) => [`${n} major`, `${n} minor`]);

export type LicenceType = "free" | "basic" | "premium" | "unlimited" | "exclusive";

export const LICENCE_ORDER: LicenceType[] = ["free", "basic", "premium", "unlimited", "exclusive"];

export const LICENCES: Record<
  LicenceType,
  { name: string; files: string; range: [number, number]; summary: string; terms: string[] }
> = {
  free: {
    name: "Free (non-profit)",
    files: "Tagged MP3",
    range: [0, 0],
    summary: "For practice, demos and non-monetised posts. Credit required.",
    terms: [
      "Non-commercial use only. You may not monetise the recording on any platform.",
      "The preview contains a SurBazaar voice tag, which must not be removed.",
      "Credit is required: \"Prod. by {producer} (SurBazaar)\".",
      "The producer keeps full ownership of the beat and may license it to others.",
    ],
  },
  basic: {
    name: "Basic lease",
    files: "MP3",
    range: [100, 1000],
    summary: "Release one song with up to 100,000 streams and 1 music video.",
    terms: [
      "Non-exclusive: the producer may keep licensing the beat to others.",
      "One (1) commercial recording, distributed with up to 100,000 combined audio streams.",
      "One (1) music video, monetisation allowed.",
      "No broadcast (TV/radio) rights. Live performance allowed at non-profit events.",
      "Credit required: \"Prod. by {producer}\".",
    ],
  },
  premium: {
    name: "Premium lease",
    files: "MP3 + WAV",
    range: [100, 3000],
    summary: "Higher caps, monetised music video and live shows.",
    terms: [
      "Non-exclusive: the producer may keep licensing the beat to others.",
      "One (1) commercial recording, up to 500,000 combined audio streams.",
      "Up to two (2) monetised music videos.",
      "Live performances allowed, including paid shows.",
      "Radio broadcast on up to 2 stations. Credit required.",
    ],
  },
  unlimited: {
    name: "Unlimited lease",
    files: "WAV (+ stems if included)",
    range: [100, 5000],
    summary: "No stream or video caps. Still non-exclusive.",
    terms: [
      "Non-exclusive: the producer may keep licensing the beat to others.",
      "One (1) commercial recording with unlimited streams, sales and videos.",
      "Live performances and broadcast allowed.",
      "Includes track stems for mixing when the producer provides them.",
      "Credit required: \"Prod. by {producer}\".",
    ],
  },
  exclusive: {
    name: "Exclusive",
    files: "WAV/MP3 (+ stems if included)",
    range: [100, 6000],
    summary: "Full rights. The beat is removed from sale.",
    terms: [
      "Exclusive: the beat is removed from SurBazaar and will not be licensed again.",
      "Unlimited commercial use, streams, videos, broadcast and performances.",
      "Licences sold before this exclusive remain valid for their holders.",
      "The producer keeps authorship credit and publishing share unless agreed otherwise in writing.",
      "Credit required: \"Prod. by {producer}\".",
    ],
  },
};

export const LICENCE_FILES: Record<LicenceType, ("mp3" | "wav" | "stems")[]> = {
  free: [],
  basic: ["mp3"],
  premium: ["mp3", "wav"],
  unlimited: ["mp3", "wav", "stems"],
  exclusive: ["mp3", "wav", "stems"],
};

export const MASTER_FILENAMES = { mp3: "master.mp3", wav: "master.wav", stems: "stems.zip" } as const;

export const REPORT_REASONS = [
  { value: "copyright", label: "Copies a copyrighted song" },
  { value: "uncleared_sample", label: "Uses an uncleared sample" },
  { value: "stolen_beat", label: "This is my beat (stolen)" },
  { value: "ai_undisclosed", label: "AI-generated but not declared" },
  { value: "offensive", label: "Offensive content" },
  { value: "other", label: "Other" },
] as const;

export const FILE_PROBLEMS = [
  { value: "wrong_beat", label: "It's a different beat from the preview" },
  { value: "voice_tag", label: "The untagged file still has a voice tag" },
  { value: "wont_open", label: "A file won't open or download" },
  { value: "missing", label: "Files are missing (e.g. no stems)" },
  { value: "quality", label: "Poor sound quality" },
  { value: "other", label: "Something else" },
] as const;

export const MIN_PAYOUT = 500;
export const HOLD_DAYS = 5;

export function genreLabel(v: string) {
  return GENRES.find((g) => g.value === v)?.label ?? v;
}

/** Short usage rights per licence, shown with icons on the beat page. */
export const USAGE: Record<LicenceType, { icon: "mic" | "stream" | "video" | "live" | "radio" | "own"; text: string }[]> = {
  free: [
    { icon: "mic", text: "Non-profit recording only" },
    { icon: "stream", text: "Non-monetised streams" },
    { icon: "video", text: "Non-monetised video" },
    { icon: "live", text: "Non-profit performances" },
    { icon: "radio", text: "No radio broadcast" },
    { icon: "own", text: "Credit the producer" },
  ],
  basic: [
    { icon: "mic", text: "1 commercial recording" },
    { icon: "stream", text: "Up to 100,000 streams" },
    { icon: "video", text: "1 music video" },
    { icon: "live", text: "Non-profit live performances" },
    { icon: "radio", text: "No radio broadcast" },
    { icon: "own", text: "Non-exclusive" },
  ],
  premium: [
    { icon: "mic", text: "1 commercial recording" },
    { icon: "stream", text: "Up to 500,000 streams" },
    { icon: "video", text: "2 monetised music videos" },
    { icon: "live", text: "For-profit live performances" },
    { icon: "radio", text: "Radio on up to 2 stations" },
    { icon: "own", text: "Non-exclusive" },
  ],
  unlimited: [
    { icon: "mic", text: "1 commercial recording" },
    { icon: "stream", text: "Unlimited streams & sales" },
    { icon: "video", text: "Unlimited music videos" },
    { icon: "live", text: "For-profit live performances" },
    { icon: "radio", text: "Unlimited radio broadcast" },
    { icon: "own", text: "Non-exclusive" },
  ],
  exclusive: [
    { icon: "mic", text: "Unlimited recordings" },
    { icon: "stream", text: "Unlimited streams & sales" },
    { icon: "video", text: "Unlimited music videos" },
    { icon: "live", text: "For-profit live performances" },
    { icon: "radio", text: "Unlimited radio & TV" },
    { icon: "own", text: "Exclusive — beat leaves the store" },
  ],
};

export const PROVINCES = ["Sindh", "Punjab", "Khyber Pakhtunkhwa", "Balochistan", "Islamabad Capital Territory", "Gilgit-Baltistan", "Azad Jammu & Kashmir"];

export const PAYMENT_METHODS = [
  { id: "jazzcash", name: "JazzCash", hint: "Send from your JazzCash app or any retailer" },
  { id: "easypaisa", name: "Easypaisa", hint: "Send from your Easypaisa app or any shop" },
  { id: "raast", name: "Raast", hint: "Free, instant — from JazzCash or any bank app" },
  { id: "bank_transfer", name: "Bank transfer", hint: "IBFT / online banking to our account" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["id"];

/** Support contact: questions and file/payment problems go to our Instagram DMs. */
export const INSTAGRAM = { handle: "surbazaar27", url: "https://instagram.com/surbazaar27", dm: "https://ig.me/m/surbazaar27" };

/** Sound kits in the public menus and on the home page. Set to true to show them again. The /kits pages keep working either way. */
export const SHOW_KITS: boolean = false;
