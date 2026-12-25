# SurBazaar — pending work

## Waiting on you (setup outside the code)
- [ ] Supabase "Magic Link" email template must contain `{{ .Token }}` (6-digit code login)
- [ ] Custom SMTP (Resend) in Supabase — needed for reliable emails and licence emails
- [x] Payment details filled (Easypaisa 03152752975, IBAN, QR) — payment page live
- [ ] Register Raast ID in the Easypaisa app (My Account → Raast ID → link 03152752975)
- [ ] Do one real Rs 10 test payment end to end, confirm it from Admin → Orders
- [ ] Decide public support contact (WhatsApp number or email) and add it to /refunds
- [ ] Cloudflare Turnstile: send the site key; put the secret key in Supabase (both at the same time)
- [ ] Phone OTP needs an SMS provider (Twilio / local provider) if we want phone login
- [ ] Google sign-in branding: pick Google Identity Services (free) or a custom domain
- [ ] Have a Pakistani IP lawyer review the licence contract template before public launch
- [ ] Delete 11 leftover audio files of removed accounts: Supabase → Storage → `previews` (5) and `masters` (6) buckets

- [ ] Supabase Auth → URL Configuration: set Site URL to https://surbazaar.pk (site is live on surbazaar.pk via Cloudflare DNS; vercel.app already redirects)
- [ ] Resend account + DNS records on surbazaar.pk; optional Zoho/Google inbox
- [ ] Vercel Spend Management limit

## Features still to build
- [ ] Seller-side onboarding flow (BeatStars-style, like the buyer flow)
- [ ] Email delivery of licence PDF + download links on payment (after SMTP)
- [ ] Licence upgrade (Basic → Premium/Unlimited by paying the difference)
- [ ] Payment gateways (JazzCash / Easypaisa / card) — currently manual confirmation
- [ ] Exclusive "Make an offer" / negotiation
- [ ] Fingerprint gaps: pitch-shifted or remixed copies are not caught yet
- [ ] Outside-catalogue check (BeatStars/YouTube): needs a paid audio-recognition API
- [ ] 7 older beats offer Exclusive without the "not sold elsewhere" confirmation (admin shows a badge; producer is asked on next edit)
- [ ] Licence upgrade (Basic → Premium etc., pay the difference)
- [ ] Admin → Beats: press "Check buyer files" a few times so all existing uploads get checked
- [ ] Voice tag left in "untagged" files can't be detected automatically — relies on buyer reports

## Done recently
- Domain surbazaar.pk bought and attached (waiting for .pk DNS to update); Vercel Pro + Supabase Pro active
- Upload limit 200 MB for masters/stems; leaked-password protection on; auth redirect URLs include surbazaar.pk
- Auto licensing: producer-set terms, frozen terms per sale, contract PDF with QR, exclusive aftermath + notifications
- 5-day earnings review hold (was 14)
- Seller safety: 3 free uploads, CNIC + selfie review, verified badge, strikes, audio fingerprint duplicate check

## Analytics (GA4 G-DJYRLZ2FLG) — your steps
- [ ] GA: Enhanced measurement → Page views → untick "Page changes based on browser history events"
- [ ] GA: after events show up (≤24h), Admin → Events → mark sign_up and purchase as key events
- [ ] Search Console: add Domain property surbazaar.pk, TXT record in Cloudflare, then link it in GA
- [ ] Use UTM links in Instagram bio / stories / WhatsApp

## International payments
- [ ] Open a Payoneer account; use "Request a Payment" links for buyers abroad who DM (confirm their orders manually in Admin)
- [ ] Apply for a Safepay merchant account (cards, local + international); then I build the card checkout
- [ ] India: payments not supported for now (Indian import ban + bank blocks) — reply to Indian DMs that free downloads work
- [x] Checkout shows "Buying from outside Pakistan?" → Instagram DM, only for visitors outside Pakistan

- [ ] Sound kits hidden from menus + home page (25 Dec). To show again: SHOW_KITS = true in src/lib/constants.ts
