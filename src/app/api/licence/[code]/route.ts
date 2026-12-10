import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { LICENCE_FILES, LICENCES, type LicenceType } from "@/lib/constants";
import type { LicenceTerms } from "@/lib/licence-terms";
import { date, pkr } from "@/lib/utils";

// Standard PDF fonts only cover Latin-1; replace anything else so generation never fails.
const clean = (s: string) => s.replace(/[—–]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const words = clean(text).split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(t, size) > width && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

type Billing = {
  account_type?: string; first_name?: string; last_name?: string; business_name?: string | null;
  street?: string; unit?: string | null; city?: string; province?: string; country?: string; postal_code?: string | null;
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/login", request.url));

  // RLS limits this to the buyer, the producer or an admin.
  const { data: item } = await supabase
    .from("order_items")
    .select("beat_id, kit_id, beat_title, producer_name, licence_type, price_pkr, licence_code, terms, licensor_legal_name, order:orders!inner(order_number, buyer_name, buyer_email, billing, status, paid_at)")
    .eq("licence_code", code.toUpperCase())
    .maybeSingle();
  const order = item?.order as unknown as { order_number: string; buyer_name: string; buyer_email: string | null; billing: Billing | null; status: string; paid_at: string } | undefined;
  if (!item || !order || order.status !== "paid") return new NextResponse("Licence not found", { status: 404 });

  const isKit = !!item.kit_id;
  const type = (item.licence_type ?? "basic") as LicenceType;
  const fallback = LICENCES[type];
  const t: LicenceTerms = (item.terms as LicenceTerms | null) ?? {
    type, name: fallback.name, files: fallback.files, credit: `Prod. by ${item.producer_name}`, publishing_pct: 50, params: {}, usage: [],
    terms: fallback.terms.map((x) => x.replaceAll("{producer}", item.producer_name)),
  };
  const { data: check } = await supabase.rpc("verify_licence", { p_code: item.licence_code });
  const exclusiveSoldAt: string | null = check?.[0]?.exclusive_sold_at ?? null;

  const origin = request.nextUrl.origin;
  const verifyUrl = `${origin}/verify?code=${item.licence_code}`;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`SurBazaar licence ${item.licence_code}`);
  pdf.setAuthor("SurBazaar");
  pdf.setSubject(`${t.name} - ${item.beat_title}`);
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ital = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const qrPng = await QRCode.toBuffer(verifyUrl, { margin: 1, width: 240, color: { dark: "#1a140f", light: "#ffffff" } });
  const qr = await pdf.embedPng(qrPng);

  const ink = rgb(0.1, 0.08, 0.06);
  const muted = rgb(0.4, 0.36, 0.3);
  const saffron = rgb(1, 0.545, 0.1);
  const PW = 595, PH = 842, M = 56, W = PW - M * 2, BOTTOM = 92;
  let page: PDFPage = pdf.addPage([PW, PH]);
  let y = PH - M;

  const newPage = () => {
    page = pdf.addPage([PW, PH]);
    page.drawRectangle({ x: 0, y: PH - 4, width: PW, height: 4, color: saffron });
    y = PH - M;
  };
  const need = (h: number) => { if (y - h < BOTTOM) newPage(); };
  const text = (s: string, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; gap?: number } = {}) => {
    const size = o.size ?? 10, font = o.font ?? reg, x = o.x ?? M;
    for (const l of wrap(s, font, size, W - (x - M))) {
      need(size * 1.5);
      page.drawText(l, { x, y, size, font, color: o.color ?? ink });
      y -= size * 1.45;
    }
    y -= o.gap ?? 0;
  };
  const heading = (s: string) => { y -= 8; need(40); text(s, { size: 11.5, font: bold, gap: 3 }); };
  const clause = (num: string, s: string) => {
    need(16);
    page.drawText(num, { x: M, y, size: 10, font: bold, color: saffron });
    text(s, { x: M + 26, gap: 3 });
  };

  // ---------- Header ----------
  page.drawRectangle({ x: 0, y: PH - 8, width: PW, height: 8, color: saffron });
  page.drawImage(qr, { x: PW - M - 78, y: PH - M - 72, width: 78, height: 78 });
  page.drawText("Scan to verify", { x: PW - M - 72, y: PH - M - 84, size: 7.5, font: reg, color: muted });
  text("SurBazaar", { size: 22, font: bold });
  text(isKit ? "Sound kit licence agreement" : "Beat licence agreement", { size: 12, color: muted, gap: 10 });
  text(t.name.toUpperCase(), { size: 16, font: bold, color: saffron, gap: 8 });

  const billing = order.billing ?? {};
  const licenseeName = billing.account_type === "business" && billing.business_name
    ? `${billing.business_name} (represented by ${[billing.first_name, billing.last_name].filter(Boolean).join(" ")})`
    : [billing.first_name, billing.last_name].filter(Boolean).join(" ") || order.buyer_name;
  const address = [billing.street, billing.unit, billing.city, billing.province, billing.postal_code, billing.country].filter(Boolean).join(", ");
  const licensor = item.licensor_legal_name ? `${item.licensor_legal_name}, trading as "${item.producer_name}"` : `"${item.producer_name}" (SurBazaar seller)`;
  const files = isKit ? "Kit ZIP" : type === "free" ? "Tagged MP3" : LICENCE_FILES[type].map((f) => (f === "stems" ? "Stems" : f.toUpperCase())).join(", ");

  const rows: [string, string][] = [
    ["Licence code", item.licence_code],
    [isKit ? "Sound kit" : "Beat", item.beat_title],
    [isKit ? "Kit ID" : "Beat ID", (isKit ? item.kit_id : item.beat_id) ?? "-"],
    ["Order", order.order_number],
    ["Fee paid", pkr(item.price_pkr)],
    ["Effective date", date(order.paid_at)],
    ["Files delivered", files],
  ];
  for (const [k, v] of rows) {
    page.drawText(clean(k), { x: M, y, size: 9.5, font: bold, color: muted });
    page.drawText(clean(v), { x: M + 120, y, size: 9.5, font: reg, color: ink });
    y -= 15;
  }

  // ---------- 1. Parties ----------
  heading("1. Parties");
  clause("1.1", `Licensor: ${licensor}, the producer and owner of the ${isKit ? "sounds" : "beat"} ("Producer").`);
  clause("1.2", `Licensee: ${licenseeName}${address ? `, ${address}` : ""}${order.buyer_email ? ` (${order.buyer_email})` : ""} ("Licensee").`);
  clause("1.3", "SurBazaar issues this agreement on the Producer's behalf and keeps the official record of it.");

  // ---------- 2. Rights granted ----------
  heading("2. Rights granted");
  t.terms.forEach((s, i) => clause(`2.${i + 1}`, s));

  // ---------- 3. Exclusive / later exclusive sale ----------
  if (!isKit && type === "exclusive") {
    heading("3. Earlier licences");
    const n = t.prior_licences ?? 0;
    clause("3.1", n > 0
      ? `${n} non-exclusive licence(s) for this beat were sold before this exclusive. They remain valid under their own terms, and songs already made under them may stay published.`
      : "No other paid licences for this beat were sold before this exclusive.");
    clause("3.2", "From the effective date the Producer will not license this beat to anyone else and it has been removed from sale on SurBazaar.");
  } else if (!isKit && exclusiveSoldAt) {
    heading("3. Later exclusive sale");
    clause("3.1", `On ${date(exclusiveSoldAt)} the exclusive rights to this beat were sold to another licensee. This licence was issued before that sale and remains fully valid under its terms.`);
  }

  // ---------- 4. General ----------
  const base = !isKit && (type === "exclusive" || exclusiveSoldAt) ? 4 : 3;
  heading(`${base}. Ownership and warranties`);
  clause(`${base}.1`, `The Producer confirms the ${isKit ? "sounds are" : "beat is"} their original work and that any samples used are cleared or royalty-free.`);
  clause(`${base}.2`, `The Producer keeps the copyright in the ${isKit ? "sounds" : "beat"}. The Licensee owns the new vocals, lyrics and performance they add.`);
  const decl = (item.terms as { declarations?: { ai_generated?: boolean; ai_tool?: string | null; exclusive_free_confirmed_at?: string | null } } | null)?.declarations;
  let w = 3;
  if (decl) {
    clause(`${base}.${w++}`, decl.ai_generated
      ? `The Producer declared that the beat was made fully or partly with AI (${decl.ai_tool || "tool not named"}) and that the tool's terms allow commercial use.`
      : "The Producer declared that the beat was not made with AI music generation tools.");
    if (type === "exclusive" && decl.exclusive_free_confirmed_at) {
      clause(`${base}.${w++}`, "The Producer declared that no exclusive licence for the beat had been granted anywhere else, and will remove it from sale on other platforms.");
    }
  }
  clause(`${base}.${w}`, "If any of these declarations is untrue, the Licensee is entitled to a full refund, and the Producer is responsible for any claims that result.");
  heading(`${base + 1}. Restrictions`);
  clause(`${base + 1}.1`, "This licence is personal to the Licensee and may not be resold, sublicensed or transferred.");
  clause(`${base + 1}.2`, `The Licensee may not register the ${isKit ? "raw sounds" : "beat itself (without new vocals or performance)"} with Content ID or any fingerprinting service.`);
  if (!isKit && type !== "exclusive") clause(`${base + 1}.3`, "Using the beat beyond these limits needs a higher licence, bought before the limit is passed.");
  heading(`${base + 2}. Term and termination`);
  clause(`${base + 2}.1`, "This licence starts on the effective date and does not expire, as long as its terms are followed.");
  clause(`${base + 2}.2`, "It ends automatically if the order is refunded or the payment is reversed, or if the Licensee seriously breaks these terms. All use must then stop.");
  heading(`${base + 3}. Law and disputes`);
  clause(`${base + 3}.1`, "This agreement is governed by the laws of the Islamic Republic of Pakistan, including the Copyright Ordinance, 1962.");
  clause(`${base + 3}.2`, "Disputes are first raised with SurBazaar support for mediation; if unresolved, the courts of Pakistan have jurisdiction.");

  // ---------- Signatures ----------
  y -= 10;
  need(110);
  const boxW = (W - 16) / 2, boxH = 88, top = y;
  const sig = (x: number, label: string, name: string, how: string, when: string) => {
    page.drawRectangle({ x, y: top - boxH, width: boxW, height: boxH, borderColor: muted, borderWidth: 0.6 });
    page.drawText(label, { x: x + 10, y: top - 16, size: 8.5, font: bold, color: muted });
    page.drawText(clean(name).slice(0, 44), { x: x + 10, y: top - 36, size: 13, font: ital, color: ink });
    let yy = top - 54;
    for (const l of wrap(how, reg, 7.5, boxW - 20)) { page.drawText(l, { x: x + 10, y: yy, size: 7.5, font: reg, color: muted }); yy -= 10; }
    page.drawText(clean(`Date: ${when}`), { x: x + 10, y: top - boxH + 8, size: 7.5, font: reg, color: muted });
  };
  sig(M, "LICENSOR", item.licensor_legal_name ?? item.producer_name,
    "Signed electronically by listing the work under the SurBazaar Seller Terms.", date(order.paid_at));
  sig(M + boxW + 16, "LICENSEE", licenseeName.split(" (")[0],
    "Signed electronically by completing payment for this licence.", date(order.paid_at));
  y = top - boxH - 10;

  // ---------- Footer on every page ----------
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 70 }, end: { x: PW - M, y: 70 }, thickness: 0.5, color: muted });
    p.drawText(clean(`Verify at ${verifyUrl}`), { x: M, y: 56, size: 8, font: reg, color: muted });
    p.drawText(clean(`Licence ${item.licence_code} - issued electronically by SurBazaar on behalf of the producer.`), { x: M, y: 44, size: 8, font: reg, color: muted });
    p.drawText(`Page ${i + 1} of ${pages.length}`, { x: PW - M - 50, y: 44, size: 8, font: reg, color: muted });
  });

  const bytes = await pdf.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="SurBazaar-licence-${item.licence_code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
