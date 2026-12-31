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

## Sales panel (`/sales`)

Leads, clients and rentals, stored in Postgres (`DATABASE_URL`; tables are created on first use).

- `lib/sales/db.ts`: connection and schema. `lib/sales/store.ts`: queries.
- `lib/sales/lemlist.ts`: lemlist API client. `lib/sales/sync.ts`: the sync.
  - Pull: campaigns, their leads and recent activities, on the "Sinhronizuj" button and once a day by cron (`vercel.json`).
  - Webhook: after the first sync on production the app registers `/api/lemlist/webhook` in lemlist, so events arrive as they happen.
  - Push: a lead added in the panel can be added to a campaign; edits to name, company and job title go back to lemlist
    (the only fields its API lets you change).
  - A lead's status follows lemlist until someone sets it by hand in the panel.
- Clients and rentals live only in the panel.
- Lead conversation: `lib/sales/messages.ts` reads the lead's messages from the lemlist inbox (shown as text only) and
  sends replies from the mailbox that last wrote to the lead.
- Offer for a lead: "Napravi ponudu" opens the assistant with the lead and their message as context (`/?lead=<id>`).
  "Sačuvaj i pošalji" stores the offer (`sales_offers`) and returns to the lead with an email holding a link to
  `/o/<token>`, the client-facing offer page. That page needs no login and never includes the internal cost lines.
- Offer editor (`/sales/offers/<id>`, `components/sales/OfferEditor.tsx`): write an offer by hand, change one the
  assistant made, or attach a ready-made file (PDF, Word, Excel, image, up to 4 MB, stored in `sales_offers.file_data`).
  "Izračunaj po cenovniku" fills the form from `lib/pricing.ts`. The client link stays the same after an edit; with
  "samo fajl" the link shows only a download page (`/o/<token>/file`).
- Statistics tab (`components/sales/StatsTab.tsx`, `salesStats` in `lib/sales/store.ts`): the funnel per channel and
  per lemlist campaign (leads, replies, offers, deals), offer outcomes, reasons for rejection, for a chosen period.
- The assistant can search the internet (Anthropic's web search tool, declared in `lib/tools.ts`). It has to be
  enabled for the organisation in the Claude Console and is billed per search on top of tokens.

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
