# BizRent offer assistant

Chat app for BizRent staff. An employee describes the car a client wants, the
assistant finds live listings on polovniautomobili.com, collects the rental
period, contracted kilometres, service package and number of services, and
produces the client offer in BizRent's layout as an editable Word document with
the listing photo (print / PDF from the browser also works).

## How it works

- `app/api/chat/route.ts`: the chat loop (Claude Opus 5.6 with tools), streamed to the browser.
- `lib/tools.ts`: the three tools the assistant can call and its instructions.
- `lib/scraper.ts`: car search. Uses the Apify actor when `APIFY_TOKEN` is set;
  otherwise reads the site directly, which the site blocks from most servers.
- `lib/catalog.ts`: rental types, their options and the package texts, taken from bizrent.rs.
- `lib/pricing.ts`: **the cost rates**. They are placeholders until the real formula is confirmed.
- `lib/docx.ts` and `app/api/offer-docx`: the Word document.
- `auth.ts`: Microsoft sign-in, limited to the domains in `ALLOWED_EMAIL_DOMAINS`.
- `components/OfferCard.tsx`: the offer document.

## Environment variables

See `.env.example`. All of them are set in Vercel, never committed.

## Microsoft sign-in setup

1. Entra admin center → App registrations → New registration, single tenant.
2. Redirect URI (Web): `https://<your-domain>/api/auth/callback/microsoft-entra-id`
3. Copy the Application (client) ID → `AUTH_MICROSOFT_ENTRA_ID_ID`.
4. Certificates & secrets → New client secret → its Value → `AUTH_MICROSOFT_ENTRA_ID_SECRET`.
5. `AUTH_MICROSOFT_ENTRA_ID_ISSUER` = `https://login.microsoftonline.com/<Directory (tenant) ID>/v2.0`

## Local development

```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev
```
