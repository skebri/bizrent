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
- Lead conversation: `lib/sales/messages.ts` merges the lead's messages from the lemlist inbox (shown as text only)
  with the panel's own record (`sales_messages`) and decides how the seller can answer (`SendRoutes`):
  - lemlist lead with an earlier email: reply in that thread, from the mailbox that last wrote to them;
  - LinkedIn message through lemlist, when the lead has a LinkedIn profile or conversation;
  - any other lead with an email address (website inquiry, direct email): the connected Microsoft mailbox
    (`lib/sales/mailbox.ts`, Microsoft Graph `sendMail`, turned on by the `MS_MAIL_*` variables; written from the
    documentation and not yet run against a real tenant). Until it is connected the panel opens the seller's own mail
    program with the text ready and records the message once the seller marks it as sent.
  - lemlist marks from the panel (`/api/sales/leads/<id>/lemlist`): interested, not interested, pause and resume of
    the campaign's automatic steps. Campaigns and outreach themselves stay in lemlist.
  Importing a shared inbox is not built; incoming mail belongs in `sales_messages` (`fromLead: true`).
- Natural and legal persons: every lead has `person_kind` (`fizicko` / `pravno`), shown and filterable on leads,
  offers and statistics; an accepted offer creates the client with the same kind.
- Due diligence: status, checklist by person kind, report number and finding on the lead (`dd_*` columns,
  `lib/sales/due-diligence.ts`), with a badge on every lead, conversation and offer. `requestCheckpointReport` is the
  place for the Checkpoint integration (`CHECKPOINT_API_KEY`, `CHECKPOINT_API_BASE`); until then it is filled by hand.
  Changing the person kind resets the check.
- Internal calculation of an offer (`sales_offers.internal`, `Offer.costItems`): one row per cost (vehicle, kasko,
  registration, regular service, brake service, tyres, tyre hotel, detailing, GPS, other) plus the BizRent fee, editable
  in the offer editor. Unit prices in `lib/pricing.ts` are placeholders. The client page never receives these rows.
- Offers from a dealer's document: when the car has no listing photo, `lib/doc-photo.ts` takes the largest photo out
  of the attached PDF or Word file, in the browser.
- Offer for a lead: "Napravi ponudu" opens the assistant with the lead and their message as context (`/?lead=<id>`).
  "Sačuvaj i pošalji" stores the offer (`sales_offers`) and returns to the lead with an email holding a link to
  `/o/<token>`, the client-facing offer page. That page needs no login and never includes the internal cost lines.
- Several offers for one lead: opened from a lead who wrote something, the assistant reads the message and proposes
  the offers as buttons (`offer_options` tool in `lib/tools.ts`). It can make several offers in one conversation, and a
  fleet request sets `vehicleCount` (rate per vehicle plus the monthly total). The bar under the offers saves the chosen
  ones and returns to the lead with one email holding all the links (`/sales?lead=<id>&offer=<id>,<id>`).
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
