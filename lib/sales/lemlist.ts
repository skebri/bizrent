/**
 * Thin client for the lemlist API (https://developer.lemlist.com).
 * Auth is HTTP Basic with an empty user name and the API key as the password.
 */
const base = () => (process.env.LEMLIST_API_BASE || "https://api.lemlist.com/api").replace(/\/$/, "");

export const lemlistConfigured = () => Boolean(process.env.LEMLIST_API_KEY);

export class LemlistError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown, attempt = 0): Promise<T> {
  const key = process.env.LEMLIST_API_KEY;
  if (!key) throw new LemlistError(0, "LEMLIST_API_KEY nije podešen.");
  const res = await fetch(base() + path, {
    method,
    headers: {
      Authorization: "Basic " + Buffer.from(":" + key).toString("base64"),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  // The limit is 20 requests per 2 seconds; lemlist says how long to wait.
  if (res.status === 429 && attempt < 4) {
    const wait = Math.min(Number(res.headers.get("retry-after")) || 2, 10);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return call<T>(method, path, body, attempt + 1);
  }
  const text = await res.text();
  if (!res.ok) {
    const hint =
      res.status === 401 || res.status === 400 || res.status === 403
        ? "lemlist nije prihvatio API ključ"
        : `lemlist greška ${res.status}`;
    throw new LemlistError(res.status, `${hint}: ${text.slice(0, 200)}`);
  }
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new LemlistError(res.status, "lemlist je vratio neočekivan odgovor.");
  }
}

export interface LlCampaign {
  _id: string;
  name: string;
  status?: string;
}

export async function listCampaigns(): Promise<LlCampaign[]> {
  const all: LlCampaign[] = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const raw = await call<LlCampaign[] | { campaigns?: LlCampaign[] }>(
      "GET",
      `/campaigns?version=v2&limit=100&offset=${offset}`,
    );
    const page = Array.isArray(raw) ? raw : (raw?.campaigns ?? []);
    all.push(...page);
    if (page.length < 100) break;
  }
  return all;
}

export interface LlExportLead {
  _id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  jobTitle?: string;
  phone?: string;
  linkedinUrl?: string;
  emailStatus?: string;
  lastState?: string;
  status?: string;
  lemlistContactId?: string;
}

/** Every lead of a campaign with its contact fields and last state. */
export async function exportCampaignLeads(campaignId: string): Promise<LlExportLead[]> {
  const raw = await call<LlExportLead[]>(
    "GET",
    `/v2/campaigns/${encodeURIComponent(campaignId)}/export/leads?state=all&format=json`,
  );
  return Array.isArray(raw) ? raw.filter((l) => l && typeof l._id === "string") : [];
}

export interface LlActivity {
  _id: string;
  type: string;
  leadId?: string;
  campaignId?: string;
  campaignName?: string;
  createdAt: string;
  subject?: string;
}

/** Activities created since `since`, oldest pages last. Stops after `maxPages` pages of 100. */
export async function listActivitiesSince(since: Date | null, maxPages = 30): Promise<LlActivity[]> {
  const all: LlActivity[] = [];
  const min = since ? `&minDate=${encodeURIComponent(since.toISOString())}` : "";
  for (let page = 0; page < maxPages; page++) {
    const batch = await call<LlActivity[]>("GET", `/activities?version=v2&limit=100&offset=${page * 100}${min}`);
    if (!Array.isArray(batch)) break;
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

export interface LlLeadInput {
  email?: string;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  jobTitle?: string;
  phone?: string;
  linkedinUrl?: string;
}

export async function createLead(campaignId: string, lead: LlLeadInput): Promise<{ _id: string; contactId?: string }> {
  const body = Object.fromEntries(Object.entries(lead).filter(([, v]) => v));
  return call("POST", `/campaigns/${encodeURIComponent(campaignId)}/leads/`, body);
}

/** lemlist lets the API change only these four fields of an existing lead. */
export async function updateLead(
  campaignId: string,
  leadId: string,
  fields: Pick<LlLeadInput, "firstName" | "lastName" | "companyName" | "jobTitle">,
): Promise<void> {
  await call(
    "PATCH",
    `/campaigns/${encodeURIComponent(campaignId)}/leads/${encodeURIComponent(leadId)}?updateStrategy=overwriteIgnoreEmpty`,
    fields,
  );
}

export async function listWebhooks(): Promise<{ _id: string; targetUrl: string }[]> {
  const raw = await call<{ _id: string; targetUrl: string }[]>("GET", "/hooks");
  return Array.isArray(raw) ? raw : [];
}

export async function addWebhook(targetUrl: string, secret: string): Promise<void> {
  await call("POST", "/hooks", { targetUrl, secret });
}

export interface LlMessage {
  _id: string;
  type: string;
  createdAt: string;
  subject?: string;
  message?: string;
  text?: string;
  body?: string;
  fromEmail?: string;
  sendUserId?: string;
  sendUserName?: string;
  sendUserEmail?: string;
  sendUserMailboxId?: string;
}

/** The whole conversation with a contact, across campaigns and channels. */
export async function getContactMessages(contactId: string): Promise<LlMessage[]> {
  const all: LlMessage[] = [];
  for (let skip = 0; skip < 300; skip += 100) {
    const raw = await call<{ data?: LlMessage[] } | LlMessage[]>(
      "GET",
      `/inbox/${encodeURIComponent(contactId)}?limit=100&skip=${skip}`,
    );
    const page = Array.isArray(raw) ? raw : (raw?.data ?? []);
    all.push(...page.filter((m) => m && typeof m._id === "string"));
    if (page.length < 100) break;
  }
  return all;
}

/** The contact behind a lead, for leads stored before the contact id was known. */
export async function findContactId(leadId: string): Promise<string | null> {
  const raw = await call<{ contactId?: string }[] | { contactId?: string }>(
    "GET",
    `/leads?version=v2&id=${encodeURIComponent(leadId)}`,
  );
  const first = Array.isArray(raw) ? raw[0] : raw;
  return first?.contactId ?? null;
}

export interface LlSender {
  sendUserId: string;
  sendUserEmail: string;
  sendUserMailboxId: string;
}

/** Sends an email from a team mailbox, as a reply in the existing thread when there is one. */
export async function sendEmail(
  sender: LlSender,
  to: { contactId: string; leadId?: string | null },
  email: { html: string; subject?: string; replyToActivityId?: string },
): Promise<void> {
  await call("POST", "/inbox/email", {
    ...sender,
    contactId: to.contactId,
    ...(to.leadId ? { leadId: to.leadId } : {}),
    ...(email.subject ? { subject: email.subject } : {}),
    message: email.html,
    ...(email.replyToActivityId ? { replyToActivityId: email.replyToActivityId } : {}),
  });
}

/** Sends a LinkedIn message from a team member's connected LinkedIn account. */
export async function sendLinkedin(sendUserId: string, to: { contactId: string; leadId: string }, message: string): Promise<void> {
  await call("POST", "/inbox/linkedin", { sendUserId, leadId: to.leadId, contactId: to.contactId, message });
}

export type LlLeadMark = "interested" | "notinterested" | "pause" | "resume";

/**
 * Marks a lead in lemlist. Interested and not interested apply across campaigns;
 * pause and resume stop and restart the campaign's automatic steps for this lead only.
 */
export async function markLead(leadId: string, mark: LlLeadMark): Promise<void> {
  const path = { interested: "interested", notinterested: "notinterested", pause: "pause", resume: "start" }[mark];
  await call("POST", `/leads/${path}/${encodeURIComponent(leadId)}`);
}
