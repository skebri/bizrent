import { createHmac, timingSafeEqual } from "node:crypto";
import { getState, query, setState } from "./db";
import {
  addWebhook,
  createLead,
  exportCampaignLeads,
  lemlistConfigured,
  listActivitiesSince,
  listCampaigns,
  listWebhooks,
  updateLead,
  type LlActivity,
  type LlExportLead,
} from "./lemlist";
import { loadConversation, NoConversationError } from "./messages";
import { fillLemlistSource, leadsNeedingReplyText, saveLastReply } from "./store";
import type { Lead, LeadStage, LemlistCampaign, SyncStatus } from "./types";

interface SyncState {
  lastRunAt: string | null;
  lastOk: boolean | null;
  lastMessage: string | null;
  /** Activities are fetched from this moment on the next run. */
  activitiesSince: string | null;
  runningSince: string | null;
  webhookUrl: string | null;
}
const EMPTY: SyncState = {
  lastRunAt: null,
  lastOk: null,
  lastMessage: null,
  activitiesSince: null,
  runningSince: null,
  webhookUrl: null,
};
const STATE_KEY = "lemlist_sync";
const CAMPAIGNS_KEY = "lemlist_campaigns";

/** Where the lead stands in the panel's pipeline, judged from a lemlist state or activity type. */
export function stageFromLemlist(state: string | null | undefined): LeadStage {
  const v = state ?? "";
  if (/NotInterested$|^notInterested$|Unsubscribed$/.test(v)) return "izgubljen";
  if (/Interested$|^interested$|^meetingBooked$/.test(v)) return "zainteresovan";
  if (/^(contacted|hooked|attracted|warmed)$|^(emails|linkedin|whatsapp|sms|aircall|api|manual)[A-Z]/.test(v)) {
    return /Failed$|Bounced$|Skipped$|Ignored$/.test(v) ? "novi" : "kontaktiran";
  }
  return "novi";
}

export async function syncStatus(): Promise<SyncStatus> {
  const state = (await getState<SyncState>(STATE_KEY)) ?? EMPTY;
  return {
    configured: lemlistConfigured(),
    lastRunAt: state.lastRunAt,
    lastOk: state.lastOk,
    lastMessage: state.lastMessage,
    webhookActive: Boolean(state.webhookUrl),
  };
}

export async function cachedCampaigns(): Promise<LemlistCampaign[]> {
  return (await getState<LemlistCampaign[]>(CAMPAIGNS_KEY)) ?? [];
}

/* ---------- webhook ---------- */

/** Shared secret lemlist echoes back in each webhook call. Derived, so it needs no extra setting. */
export function webhookSecret(): string | null {
  const base = process.env.LEMLIST_WEBHOOK_SECRET || process.env.AUTH_SECRET;
  if (!base) return null;
  return process.env.LEMLIST_WEBHOOK_SECRET || createHmac("sha256", base).update("lemlist-webhook").digest("hex");
}

export function webhookSecretMatches(given: unknown): boolean {
  const expected = webhookSecret();
  if (!expected || typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Public address lemlist should call, known only on the production deployment. */
function webhookTarget(): string | null {
  if (process.env.LEMLIST_WEBHOOK_URL) return process.env.LEMLIST_WEBHOOK_URL;
  if (process.env.VERCEL_ENV !== "production") return null;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}/api/lemlist/webhook` : null;
}

async function ensureWebhook(): Promise<string | null> {
  const target = webhookTarget();
  const secret = webhookSecret();
  if (!target || !secret) return null;
  const hooks = await listWebhooks();
  if (!hooks.some((h) => h.targetUrl === target)) await addWebhook(target, secret);
  return target;
}

/* ---------- pull ---------- */

function leadRecord(l: LlExportLead, campaign: LemlistCampaign) {
  const state = l.lastState || l.status || null;
  return {
    id: l._id,
    email: l.email?.trim() || null,
    first_name: l.firstName ?? "",
    last_name: l.lastName ?? "",
    company_name: l.companyName ?? "",
    job_title: l.jobTitle ?? "",
    phone: l.phone ?? "",
    linkedin_url: l.linkedinUrl ?? "",
    contact_id: l.lemlistContactId ?? null,
    campaign_id: campaign.id,
    campaign_name: campaign.name,
    state,
    email_status: l.emailStatus ?? null,
    stage: stageFromLemlist(state),
  };
}

async function upsertLeads(records: ReturnType<typeof leadRecord>[]): Promise<void> {
  if (!records.length) return;
  // A lead typed into the panel that is also in lemlist becomes one row, matched by email.
  const unlinked = await query<{ id: string; email: string }>(
    "select id, lower(email) as email from sales_leads where lemlist_lead_id is null and email is not null",
  );
  if (unlinked.length) {
    const taken = new Set(
      (await query<{ lemlist_lead_id: string }>("select lemlist_lead_id from sales_leads where lemlist_lead_id is not null")).map(
        (r) => r.lemlist_lead_id,
      ),
    );
    const byEmail = new Map(records.filter((r) => r.email && !taken.has(r.id)).map((r) => [r.email!.toLowerCase(), r]));
    for (const row of unlinked) {
      const match = byEmail.get(row.email);
      if (!match) continue;
      byEmail.delete(row.email);
      await query("update sales_leads set lemlist_lead_id = $2 where id = $1", [row.id, match.id]);
    }
  }
  for (let i = 0; i < records.length; i += 500) {
    await query(
      `insert into sales_leads (
         lemlist_lead_id, email, first_name, last_name, company_name, job_title, phone, linkedin_url,
         lemlist_contact_id, lemlist_campaign_id, lemlist_campaign_name, lemlist_state, email_status, stage, source)
       select x.id, x.email, x.first_name, x.last_name, x.company_name, x.job_title, x.phone, x.linkedin_url,
         x.contact_id, x.campaign_id, x.campaign_name, x.state, x.email_status, x.stage, 'lemlist'
       from jsonb_to_recordset($1::jsonb) as x(
         id text, email text, first_name text, last_name text, company_name text, job_title text, phone text,
         linkedin_url text, contact_id text, campaign_id text, campaign_name text, state text, email_status text, stage text)
       on conflict (lemlist_lead_id) do update set
         email = coalesce(excluded.email, sales_leads.email),
         first_name = excluded.first_name,
         last_name = excluded.last_name,
         company_name = excluded.company_name,
         job_title = excluded.job_title,
         phone = coalesce(nullif(excluded.phone, ''), sales_leads.phone),
         linkedin_url = coalesce(nullif(excluded.linkedin_url, ''), sales_leads.linkedin_url),
         lemlist_contact_id = excluded.lemlist_contact_id,
         lemlist_campaign_id = excluded.lemlist_campaign_id,
         lemlist_campaign_name = excluded.lemlist_campaign_name,
         lemlist_state = excluded.lemlist_state,
         email_status = excluded.email_status,
         stage = case when sales_leads.stage_manual then sales_leads.stage else excluded.stage end,
         sync_error = null,
         updated_at = now()`,
      [JSON.stringify(records.slice(i, i + 500))],
    );
  }
}

async function storeActivities(activities: LlActivity[], campaignNames: Map<string, string>): Promise<number> {
  const records = activities
    .filter((a) => a && a._id && a.leadId && a.type && a.createdAt)
    .map((a) => ({
      id: a._id,
      lead: a.leadId!,
      type: a.type,
      campaign_name: a.campaignName ?? (a.campaignId ? (campaignNames.get(a.campaignId) ?? null) : null),
      subject: typeof a.subject === "string" ? a.subject.slice(0, 300) : null,
      created_at: a.createdAt,
    }));
  let stored = 0;
  for (let i = 0; i < records.length; i += 500) {
    const rows = await query(
      `insert into sales_activities (id, lead_id, type, campaign_name, subject, created_at)
       select x.id, l.id, x.type, x.campaign_name, x.subject, x.created_at
       from jsonb_to_recordset($1::jsonb) as x(id text, lead text, type text, campaign_name text, subject text, created_at timestamptz)
       join sales_leads l on l.lemlist_lead_id = x.lead
       on conflict (id) do nothing
       returning lead_id`,
      [JSON.stringify(records.slice(i, i + 500))],
    );
    stored += rows.length;
  }
  if (stored) {
    await query(
      `update sales_leads l set last_activity_at = a.created_at, last_activity_type = a.type
       from (select distinct on (lead_id) lead_id, created_at, type from sales_activities order by lead_id, created_at desc) a
       where a.lead_id = l.id and l.last_activity_at is distinct from a.created_at`,
    );
  }
  return stored;
}

export interface SyncResult {
  ok: boolean;
  message: string;
}

/** Pulls campaigns, leads and activities from lemlist into the panel. */
export async function runSync(): Promise<SyncResult> {
  if (!lemlistConfigured()) return { ok: false, message: "lemlist API ključ nije podešen (LEMLIST_API_KEY)." };
  const state = { ...EMPTY, ...((await getState<SyncState>(STATE_KEY)) ?? {}) };
  if (state.runningSince && Date.now() - Date.parse(state.runningSince) < 5 * 60_000) {
    return { ok: false, message: "Sinhronizacija je već u toku." };
  }
  const startedAt = new Date();
  await setState(STATE_KEY, { ...state, runningSince: startedAt.toISOString() });

  let result: SyncResult;
  let webhookUrl = state.webhookUrl;
  let activitiesSince = state.activitiesSince;
  try {
    const campaigns: LemlistCampaign[] = (await listCampaigns()).map((c) => ({
      id: c._id,
      name: c.name,
      status: c.status ?? "",
    }));
    await setState(CAMPAIGNS_KEY, campaigns);

    let leadCount = 0;
    const seen = new Set<string>();
    for (const campaign of campaigns) {
      if (campaign.status === "draft") continue;
      const leads = (await exportCampaignLeads(campaign.id)).filter((l) => !seen.has(l._id) && seen.add(l._id));
      await upsertLeads(leads.map((l) => leadRecord(l, campaign)));
      leadCount += leads.length;
    }

    await fillLemlistSource();

    // Overlap by an hour so nothing created during the previous run is missed.
    const since = activitiesSince ? new Date(Date.parse(activitiesSince) - 3_600_000) : null;
    const activities = await listActivitiesSince(since);
    const stored = await storeActivities(activities, new Map(campaigns.map((c) => [c.id, c.name])));
    activitiesSince = startedAt.toISOString();

    // Fetch the text of new replies, so the list can show what each lead wrote.
    let replies = 0;
    for (const leadId of await leadsNeedingReplyText(80)) {
      try {
        await loadConversation(leadId);
        replies++;
      } catch (err) {
        if (!(err instanceof NoConversationError)) throw err;
        await saveLastReply(leadId, null);
      }
    }

    let webhookNote = "";
    try {
      webhookUrl = (await ensureWebhook()) ?? webhookUrl;
    } catch (err) {
      webhookNote = ` Trenutna obaveštenja nisu uključena: ${err instanceof Error ? err.message : err}`;
    }
    result = {
      ok: true,
      message: `Kampanja: ${campaigns.length}, leadova: ${leadCount}, novih aktivnosti: ${stored}, pročitanih odgovora: ${replies}.${webhookNote}`,
    };
  } catch (err) {
    result = { ok: false, message: err instanceof Error ? err.message : "Sinhronizacija nije uspela." };
  }
  await setState(STATE_KEY, {
    lastRunAt: new Date().toISOString(),
    lastOk: result.ok,
    lastMessage: result.message,
    activitiesSince,
    runningSince: null,
    webhookUrl,
  } satisfies SyncState);
  return result;
}

/** One event pushed by lemlist. Creates the lead if the panel has not seen it yet. */
export async function applyWebhookEvent(event: Record<string, unknown>): Promise<void> {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const leadId = str(event.leadId);
  const type = str(event.type);
  if (!leadId || !type) return;
  const createdAt = Number.isNaN(Date.parse(str(event.createdAt))) ? new Date().toISOString() : str(event.createdAt);
  const stage = stageFromLemlist(type);
  const rows = await query<{ id: string }>(
    `insert into sales_leads (
       lemlist_lead_id, email, first_name, last_name, company_name, lemlist_contact_id,
       lemlist_campaign_id, lemlist_campaign_name, lemlist_state, stage, source)
     values ($1, nullif($2, ''), $3, $4, $5, nullif($6, ''), nullif($7, ''), nullif($8, ''), $9, $10, 'lemlist')
     on conflict (lemlist_lead_id) do update set
       lemlist_state = excluded.lemlist_state,
       -- An event only moves the lead forward, or marks it lost; it never undoes a later stage.
       stage = case
         when sales_leads.stage_manual then sales_leads.stage
         when excluded.stage = 'izgubljen' then 'izgubljen'
         when excluded.stage = 'zainteresovan' then 'zainteresovan'
         when excluded.stage = 'kontaktiran' and sales_leads.stage = 'novi' then 'kontaktiran'
         else sales_leads.stage end,
       updated_at = now()
     returning id`,
    [
      leadId,
      str(event.leadEmail) || str(event.email),
      str(event.leadFirstName) || str(event.firstName),
      str(event.leadLastName) || str(event.lastName),
      str(event.leadCompanyName) || str(event.companyName),
      str(event.contactId),
      str(event.campaignId),
      str(event.campaignName),
      type,
      stage,
    ],
  );
  const id = rows[0]?.id;
  if (!id) return;
  await fillLemlistSource();
  const activityId = str(event._id) || `hook_${leadId}_${type}_${createdAt}`;
  await query(
    `insert into sales_activities (id, lead_id, type, campaign_name, subject, created_at)
     values ($1, $2, $3, nullif($4, ''), nullif($5, ''), $6) on conflict (id) do nothing`,
    [activityId, id, type, str(event.campaignName), str(event.subject).slice(0, 300), createdAt],
  );
  await query(
    `update sales_leads set last_activity_at = $2, last_activity_type = $3
     where id = $1 and (last_activity_at is null or last_activity_at <= $2)`,
    [id, createdAt, type],
  );
  // A reply just arrived: read it now so it shows in the panel without waiting for the next sync.
  if (/Replied$/.test(type)) await loadConversation(id).catch(() => {});
}

/* ---------- push ---------- */

const message = (err: unknown) => (err instanceof Error ? err.message : "lemlist greška").slice(0, 300);

/** Adds a panel lead to a lemlist campaign. Returns the columns to store, including any error. */
export async function pushNewLead(lead: Lead, campaignId: string) {
  const campaign = (await cachedCampaigns()).find((c) => c.id === campaignId);
  try {
    const created = await createLead(campaignId, {
      email: lead.email ?? undefined,
      firstName: lead.firstName,
      lastName: lead.lastName,
      companyName: lead.companyName,
      jobTitle: lead.jobTitle,
      phone: lead.phone,
      linkedinUrl: lead.linkedinUrl,
    });
    return {
      lemlistLeadId: created._id,
      lemlistContactId: created.contactId ?? null,
      lemlistCampaignId: campaignId,
      lemlistCampaignName: campaign?.name ?? null,
      syncError: null,
    };
  } catch (err) {
    return { syncError: `Lead nije dodat u lemlist: ${message(err)}` };
  }
}

/** Sends name, company and job title edits to lemlist. Returns an error text, or null. */
export async function pushLeadEdit(lead: Lead): Promise<string | null> {
  if (!lead.lemlistLeadId || !lead.lemlistCampaignId || !lemlistConfigured()) return null;
  try {
    await updateLead(lead.lemlistCampaignId, lead.lemlistLeadId, {
      firstName: lead.firstName,
      lastName: lead.lastName,
      companyName: lead.companyName,
      jobTitle: lead.jobTitle,
    });
    return null;
  } catch (err) {
    return `Izmena nije poslata u lemlist: ${message(err)}`;
  }
}
