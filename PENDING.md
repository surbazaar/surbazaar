# SurBazaar — pending work

## Waiting on you (setup outside the code)
- [ ] Supabase "Magic Link" email template must contain `{{ .Token }}` (6-digit code login)
- [ ] Custom SMTP (Resend) in Supabase — needed for reliable emails and licence emails
- [ ] Payment details in Admin → Settings (JazzCash, Easypaisa, Raast, bank IBAN)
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

## Done recently
- Domain surbazaar.pk bought and attached (waiting for .pk DNS to update); Vercel Pro + Supabase Pro active
- Upload limit 200 MB for masters/stems; leaked-password protection on; auth redirect URLs include surbazaar.pk
- Auto licensing: producer-set terms, frozen terms per sale, contract PDF with QR, exclusive aftermath + notifications
- 14-day earnings review hold
- Seller safety: 3 free uploads, CNIC + selfie review, verified badge, strikes, audio fingerprint duplicate check
