import { query } from "./db";
import type { Client, FunnelRow, Lead, LeadOffer, LeadActivity, LeadStage, Overview, Rental, RentalEvent, SalesStats, LeadMessage } from "./types";
import { LEAD_STAGES } from "./types";

type Row = Record<string, unknown>;
const iso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : typeof v === "string" ? v : null);
const day = (v: unknown): string | null => (typeof v === "string" ? v.slice(0, 10) : null);
const num = (v: unknown): number | null => (v == null ? null : Number(v));
const s = (v: unknown): string => (typeof v === "string" ? v : "");

const LEAD_SELECT = `
  select l.*, c.name as client_name
  from sales_leads l left join sales_clients c on c.id = l.client_id`;

function toLead(r: Row): Lead {
  const checks = r.dd_checks && typeof r.dd_checks === "object" ? (r.dd_checks as Record<string, unknown>) : {};
  return {
    id: s(r.id),
    personKind: r.person_kind === "fizicko" ? "fizicko" : r.person_kind === "pravno" ? "pravno" : s(r.company_name) ? "pravno" : "fizicko",
    ddStatus: (s(r.dd_status) || "nije_uradjen") as Lead["ddStatus"],
    ddChecks: Object.keys(checks).filter((k) => checks[k] === true),
    ddNote: s(r.dd_note),
    ddReference: s(r.dd_reference),
    ddSource: s(r.dd_source) || "rucno",
    ddCheckedAt: iso(r.dd_checked_at),
    ddCheckedBy: s(r.dd_checked_by),
    email: (r.email as string | null) ?? null,
    firstName: s(r.first_name),
    lastName: s(r.last_name),
    companyName: s(r.company_name),
    jobTitle: s(r.job_title),
    phone: s(r.phone),
    linkedinUrl: s(r.linkedin_url),
    source: r.source === "lemlist" ? "lemlist" : "manual",
    channel: (r.channel as Lead["channel"]) ?? null,
    direction: (r.direction as Lead["direction"]) ?? null,
    stage: s(r.stage) as LeadStage,
    stageManual: r.stage_manual === true,
    notes: s(r.notes),
    clientId: (r.client_id as string | null) ?? null,
    clientName: (r.client_name as string | null) ?? null,
    lemlistLeadId: (r.lemlist_lead_id as string | null) ?? null,
    lemlistCampaignId: (r.lemlist_campaign_id as string | null) ?? null,
    lemlistCampaignName: (r.lemlist_campaign_name as string | null) ?? null,
    lemlistState: (r.lemlist_state as string | null) ?? null,
    lemlistPaused: Boolean(r.lemlist_paused),
    emailStatus: (r.email_status as string | null) ?? null,
    lastActivityAt: iso(r.last_activity_at),
    lastActivityType: (r.last_activity_type as string | null) ?? null,
    lastReplyAt: iso(r.last_reply_at),
    lastReplyText: (r.last_reply_text as string | null) ?? null,
    syncError: (r.sync_error as string | null) ?? null,
    createdAt: iso(r.created_at) ?? "",
    updatedAt: iso(r.updated_at) ?? "",
  };
}

function toActivity(r: Row): LeadActivity {
  return {
    id: s(r.id),
    type: s(r.type),
    createdAt: iso(r.created_at) ?? "",
    campaignName: (r.campaign_name as string | null) ?? null,
    subject: (r.subject as string | null) ?? null,
  };
}

const CLIENT_SELECT = `
  select c.*,
    (select l.id from sales_leads l where l.client_id = c.id order by l.created_at limit 1) as lead_id,
    (select count(*) from sales_rentals r where r.client_id = c.id) as total_rentals,
    (select count(*) from sales_rentals r where r.client_id = c.id and r.status = 'aktivan') as active_rentals,
    (select coalesce(sum(r.monthly_rate_eur), 0) from sales_rentals r where r.client_id = c.id and r.status = 'aktivan') as monthly_eur
  from sales_clients c`;

function toClient(r: Row): Client {
  return {
    id: s(r.id),
    kind: s(r.kind) as Client["kind"],
    name: s(r.name),
    pib: s(r.pib),
    mb: s(r.mb),
    contactPerson: s(r.contact_person),
    email: s(r.email),
    phone: s(r.phone),
    address: s(r.address),
    notes: s(r.notes),
    leadId: (r.lead_id as string | null) ?? null,
    activeRentals: Number(r.active_rentals ?? 0),
    totalRentals: Number(r.total_rentals ?? 0),
    monthlyEur: Number(r.monthly_eur ?? 0),
    createdAt: iso(r.created_at) ?? "",
    updatedAt: iso(r.updated_at) ?? "",
  };
}

// Dates are cast to text so they never shift by a day through time zone conversion.
const RENTAL_SELECT = `
  select r.*, r.start_date::text as start_day, r.end_date::text as end_day,
    r.km_updated_on::text as km_day, r.registration_expires::text as registration_day,
    r.kasko_expires::text as kasko_day, r.last_service_date::text as last_service_day,
    c.name as client_name
  from sales_rentals r join sales_clients c on c.id = r.client_id`;

function toRental(r: Row): Rental {
  return {
    id: s(r.id),
    clientId: s(r.client_id),
    clientName: s(r.client_name),
    rentalType: s(r.rental_type) as Rental["rentalType"],
    status: s(r.status) as Rental["status"],
    vehicle: s(r.vehicle),
    plate: s(r.plate),
    vin: s(r.vin),
    startDate: day(r.start_day),
    endDate: day(r.end_day),
    termMonths: num(r.term_months),
    monthlyRateEur: num(r.monthly_rate_eur),
    depositEur: num(r.deposit_eur),
    contractedKm: num(r.contracted_km),
    packageName: s(r.package_name),
    offerNumber: s(r.offer_number),
    contractNumber: s(r.contract_number),
    notes: s(r.notes),
    currentKm: num(r.current_km),
    kmUpdatedOn: day(r.km_day),
    registrationExpires: day(r.registration_day),
    kaskoExpires: day(r.kasko_day),
    servicePlace: s(r.service_place),
    serviceIntervalKm: num(r.service_interval_km),
    serviceIntervalMonths: num(r.service_interval_months),
    lastServiceDate: day(r.last_service_day),
    lastServiceKm: num(r.last_service_km),
    tiresOn: s(r.tires_on) as Rental["tiresOn"],
    tirePlace: s(r.tire_place),
    tireHotel: s(r.tire_hotel),
    tireStored: s(r.tire_stored),
    createdAt: iso(r.created_at) ?? "",
    updatedAt: iso(r.updated_at) ?? "",
  };
}

/** Builds "col = $n" pairs from a camelCase patch, keeping only known columns. */
function assignments(patch: Row, columns: Record<string, string>, start = 1) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (patch[key] === undefined) continue;
    values.push(patch[key]);
    sets.push(`${column} = $${start + values.length - 1}`);
  }
  return { sets, values };
}

/* ---------- leads ---------- */

export async function listLeads(): Promise<Lead[]> {
  const rows = await query(`${LEAD_SELECT} order by coalesce(l.last_activity_at, l.created_at) desc limit 5000`);
  return rows.map(toLead);
}

export async function getLead(id: string): Promise<Lead | null> {
  const rows = await query(`${LEAD_SELECT} where l.id = $1`, [id]);
  return rows[0] ? toLead(rows[0]) : null;
}

export async function listLeadActivities(leadId: string): Promise<LeadActivity[]> {
  const rows = await query(
    "select * from sales_activities where lead_id = $1 order by created_at desc limit 200",
    [leadId],
  );
  return rows.map(toActivity);
}

const LEAD_COLUMNS = {
  email: "email",
  firstName: "first_name",
  lastName: "last_name",
  companyName: "company_name",
  jobTitle: "job_title",
  phone: "phone",
  linkedinUrl: "linkedin_url",
  stage: "stage",
  stageManual: "stage_manual",
  channel: "channel",
  direction: "direction",
  notes: "notes",
  clientId: "client_id",
  source: "source",
  lemlistLeadId: "lemlist_lead_id",
  lemlistContactId: "lemlist_contact_id",
  lemlistCampaignId: "lemlist_campaign_id",
  lemlistCampaignName: "lemlist_campaign_name",
  syncError: "sync_error",
  lemlistPaused: "lemlist_paused",
  personKind: "person_kind",
  ddStatus: "dd_status",
  ddChecks: "dd_checks",
  ddNote: "dd_note",
  ddReference: "dd_reference",
  ddSource: "dd_source",
  ddCheckedAt: "dd_checked_at",
  ddCheckedBy: "dd_checked_by",
};
export type LeadPatch = Partial<Record<keyof typeof LEAD_COLUMNS, unknown>>;

export async function createLeadRow(data: LeadPatch): Promise<Lead> {
  const { values } = assignments(data, LEAD_COLUMNS);
  const columns = Object.entries(LEAD_COLUMNS)
    .filter(([key]) => data[key as keyof LeadPatch] !== undefined)
    .map(([, column]) => column);
  const rows = await query<{ id: string }>(
    columns.length
      ? `insert into sales_leads (${columns.join(", ")}) values (${columns.map((_, i) => `$${i + 1}`).join(", ")}) returning id`
      : "insert into sales_leads default values returning id",
    values,
  );
  return (await getLead(rows[0].id))!;
}

export async function updateLeadRow(id: string, patch: LeadPatch): Promise<Lead | null> {
  const { sets, values } = assignments(patch, LEAD_COLUMNS, 2);
  if (sets.length) {
    await query(`update sales_leads set ${sets.join(", ")}, updated_at = now() where id = $1`, [id, ...values]);
  }
  return getLead(id);
}

export async function deleteLeadRow(id: string): Promise<void> {
  await query("delete from sales_leads where id = $1", [id]);
}

/* ---------- clients ---------- */

export async function listClients(): Promise<Client[]> {
  return (await query(`${CLIENT_SELECT} order by c.name limit 5000`)).map(toClient);
}

export async function getClient(id: string): Promise<Client | null> {
  const rows = await query(`${CLIENT_SELECT} where c.id = $1`, [id]);
  return rows[0] ? toClient(rows[0]) : null;
}

const CLIENT_COLUMNS = {
  kind: "kind",
  name: "name",
  pib: "pib",
  mb: "mb",
  contactPerson: "contact_person",
  email: "email",
  phone: "phone",
  address: "address",
  notes: "notes",
};
export type ClientPatch = Partial<Record<keyof typeof CLIENT_COLUMNS, unknown>>;

export async function createClientRow(data: ClientPatch): Promise<Client> {
  const columns = Object.entries(CLIENT_COLUMNS).filter(([key]) => data[key as keyof ClientPatch] !== undefined);
  const rows = await query<{ id: string }>(
    `insert into sales_clients (${columns.map(([, c]) => c).join(", ")})
     values (${columns.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    columns.map(([key]) => data[key as keyof ClientPatch]),
  );
  return (await getClient(rows[0].id))!;
}

export async function updateClientRow(id: string, patch: ClientPatch): Promise<Client | null> {
  const { sets, values } = assignments(patch, CLIENT_COLUMNS, 2);
  if (sets.length) {
    await query(`update sales_clients set ${sets.join(", ")}, updated_at = now() where id = $1`, [id, ...values]);
  }
  return getClient(id);
}

export async function deleteClientRow(id: string): Promise<void> {
  await query("delete from sales_clients where id = $1", [id]);
}

/* ---------- rentals ---------- */

export async function listRentals(clientId?: string): Promise<Rental[]> {
  const rows = clientId
    ? await query(`${RENTAL_SELECT} where r.client_id = $1 order by r.start_date desc nulls first, r.created_at desc`, [clientId])
    : await query(`${RENTAL_SELECT} order by r.start_date desc nulls first, r.created_at desc limit 5000`);
  return rows.map(toRental);
}

export async function getRental(id: string): Promise<Rental | null> {
  const rows = await query(`${RENTAL_SELECT} where r.id = $1`, [id]);
  return rows[0] ? toRental(rows[0]) : null;
}

const RENTAL_COLUMNS = {
  clientId: "client_id",
  rentalType: "rental_type",
  status: "status",
  vehicle: "vehicle",
  plate: "plate",
  vin: "vin",
  startDate: "start_date",
  endDate: "end_date",
  termMonths: "term_months",
  monthlyRateEur: "monthly_rate_eur",
  depositEur: "deposit_eur",
  contractedKm: "contracted_km",
  packageName: "package_name",
  offerNumber: "offer_number",
  contractNumber: "contract_number",
  notes: "notes",
  currentKm: "current_km",
  kmUpdatedOn: "km_updated_on",
  registrationExpires: "registration_expires",
  kaskoExpires: "kasko_expires",
  servicePlace: "service_place",
  serviceIntervalKm: "service_interval_km",
  serviceIntervalMonths: "service_interval_months",
  lastServiceDate: "last_service_date",
  lastServiceKm: "last_service_km",
  tiresOn: "tires_on",
  tirePlace: "tire_place",
  tireHotel: "tire_hotel",
  tireStored: "tire_stored",
};
export type RentalPatch = Partial<Record<keyof typeof RENTAL_COLUMNS, unknown>>;

export async function createRentalRow(data: RentalPatch): Promise<Rental> {
  const columns = Object.entries(RENTAL_COLUMNS).filter(([key]) => data[key as keyof RentalPatch] !== undefined);
  const rows = await query<{ id: string }>(
    `insert into sales_rentals (${columns.map(([, c]) => c).join(", ")})
     values (${columns.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    columns.map(([key]) => data[key as keyof RentalPatch]),
  );
  return (await getRental(rows[0].id))!;
}

export async function updateRentalRow(id: string, patch: RentalPatch): Promise<Rental | null> {
  const { sets, values } = assignments(patch, RENTAL_COLUMNS, 2);
  if (sets.length) {
    await query(`update sales_rentals set ${sets.join(", ")}, updated_at = now() where id = $1`, [id, ...values]);
  }
  return getRental(id);
}

export async function deleteRentalRow(id: string): Promise<void> {
  await query("delete from sales_rentals where id = $1", [id]);
}

/* ---------- rental log ---------- */

function toEvent(r: Row): RentalEvent {
  return {
    id: s(r.id),
    rentalId: s(r.rental_id),
    kind: s(r.kind) as RentalEvent["kind"],
    date: day(r.event_day) ?? "",
    km: num(r.km),
    place: s(r.place),
    costEur: num(r.cost_eur),
    note: s(r.note),
  };
}

export async function listRentalEvents(rentalId: string): Promise<RentalEvent[]> {
  const rows = await query(
    `select e.*, e.event_date::text as event_day from sales_rental_events e
     where e.rental_id = $1 order by e.event_date desc, e.created_at desc limit 500`,
    [rentalId],
  );
  return rows.map(toEvent);
}

export interface NewRentalEvent {
  kind: RentalEvent["kind"];
  date: string;
  km: number | null;
  place: string;
  costEur: number | null;
  note: string;
  /** Registration or kasko: the new expiry date. */
  validUntil?: string | null;
  /** Tyre change: the set that is on the car now. */
  tiresOn?: Rental["tiresOn"];
}

/** Logs an event and carries what it says over to the rental, so deadlines move on by themselves. */
export async function createRentalEvent(rentalId: string, e: NewRentalEvent): Promise<void> {
  await query(
    `insert into sales_rental_events (rental_id, kind, event_date, km, place, cost_eur, note)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [rentalId, e.kind, e.date, e.km, e.place, e.costEur, e.note],
  );
  if (e.km != null) {
    await query(
      `update sales_rentals set current_km = $2, km_updated_on = $3::date, updated_at = now()
       where id = $1 and (current_km is null or current_km < $2)`,
      [rentalId, e.km, e.date],
    );
  }
  if (e.kind === "servis") {
    // An older service entered after the fact must not move the last service back.
    await query(
      `update sales_rentals set last_service_date = $2::date, last_service_km = coalesce($3, last_service_km),
         service_place = case when $4 <> '' and service_place = '' then $4 else service_place end, updated_at = now()
       where id = $1 and (last_service_date is null or last_service_date <= $2::date)`,
      [rentalId, e.date, e.km, e.place],
    );
  }
  if (e.kind === "registracija" && e.validUntil) {
    await query("update sales_rentals set registration_expires = $2::date, updated_at = now() where id = $1", [rentalId, e.validUntil]);
  }
  if (e.kind === "kasko" && e.validUntil) {
    await query("update sales_rentals set kasko_expires = $2::date, updated_at = now() where id = $1", [rentalId, e.validUntil]);
  }
  if (e.kind === "gume" && e.tiresOn) {
    await query("update sales_rentals set tires_on = $2, updated_at = now() where id = $1", [rentalId, e.tiresOn]);
  }
}

export async function deleteRentalEvent(rentalId: string, eventId: string): Promise<void> {
  await query("delete from sales_rental_events where id = $1 and rental_id = $2", [eventId, rentalId]);
}

/* ---------- overview ---------- */

export async function overviewNumbers(): Promise<Omit<Overview, "campaigns" | "sync">> {
  const sources = await query<{ channel: string | null; direction: string | null; leads: string; replied: string; won: string }>(
    `select channel, direction, count(*) as leads, count(last_reply_at) as replied,
       count(*) filter (where stage = 'dobijen') as won
     from sales_leads group by channel, direction order by count(*) desc`,
  );
  const [stages, clients, rentals, expiring, recent] = await Promise.all([
    query<{ stage: string; n: string }>("select stage, count(*) as n from sales_leads group by stage"),
    query<{ n: string }>("select count(*) as n from sales_clients"),
    query<{ n: string; eur: string }>(
      "select count(*) as n, coalesce(sum(monthly_rate_eur), 0) as eur from sales_rentals where status = 'aktivan'",
    ),
    query(
      `${RENTAL_SELECT} where r.status = 'aktivan' and r.end_date is not null
       and r.end_date <= current_date + 60 order by r.end_date limit 20`,
    ),
    query(
      `select a.*, l.first_name, l.last_name, l.email, l.company_name
       from sales_activities a join sales_leads l on l.id = a.lead_id
       order by a.created_at desc limit 15`,
    ),
  ]);
  const stageCounts = Object.fromEntries(LEAD_STAGES.map((st) => [st.id, 0])) as Record<LeadStage, number>;
  let leadsTotal = 0;
  for (const row of stages) {
    leadsTotal += Number(row.n);
    if (row.stage in stageCounts) stageCounts[row.stage as LeadStage] = Number(row.n);
  }
  return {
    stageCounts,
    sources: sources.map((r) => ({
      channel: r.channel,
      direction: r.direction,
      leads: Number(r.leads),
      replied: Number(r.replied),
      won: Number(r.won),
    })),
    leadsTotal,
    clientsTotal: Number(clients[0]?.n ?? 0),
    rentalsActive: Number(rentals[0]?.n ?? 0),
    monthlyActiveEur: Number(rentals[0]?.eur ?? 0),
    expiring: expiring.map(toRental),
    recentActivities: recent.map((r) => ({
      ...toActivity(r),
      leadId: s(r.lead_id),
      leadName: [s(r.first_name), s(r.last_name)].filter(Boolean).join(" ") || s(r.email) || s(r.company_name) || "Bez imena",
    })),
  };
}

/* ---------- offers ---------- */

function toOffer(r: Row): LeadOffer {
  return {
    id: s(r.id),
    token: s(r.token),
    offerNumber: s(r.offer_number),
    title: s(r.title),
    monthlyRateEur: num(r.monthly_rate_eur),
    rateSuffix: s(r.rate_suffix),
    createdBy: s(r.created_by),
    createdAt: iso(r.created_at) ?? "",
    sentAt: iso(r.sent_at),
    status: s(r.status) as LeadOffer["status"],
    viewCount: Number(r.view_count ?? 0),
    lastViewedAt: iso(r.last_viewed_at),
    decidedAt: iso(r.decided_at),
    lostReason: s(r.lost_reason),
    leadId: (r.lead_id as string | null) ?? null,
    leadName: [s(r.first_name), s(r.last_name)].filter(Boolean).join(" ") || s(r.email) || s(r.company_name),
    companyName: s(r.company_name),
    channel: (r.channel as string | null) ?? null,
    direction: (r.direction as string | null) ?? null,
    personKind: r.lead_id ? (r.person_kind === "fizicko" ? "fizicko" : "pravno") : null,
    ddStatus: r.lead_id ? ((s(r.dd_status) || "nije_uradjen") as LeadOffer["ddStatus"]) : null,
    origin: s(r.origin) || "asistent",
    fileName: (r.file_name as string | null) ?? null,
    fileOnly: Boolean(r.file_only),
  };
}

const OFFER_SELECT = `
  select o.id, o.token, o.offer_number, o.title, o.monthly_rate_eur, o.rate_suffix, o.created_by, o.created_at, o.sent_at,
    o.status, o.view_count, o.last_viewed_at, o.decided_at, o.lost_reason, o.lead_id, o.origin, o.file_name, o.file_only,
    l.first_name, l.last_name, l.email, l.company_name, l.channel, l.direction, l.person_kind, l.dd_status
  from sales_offers o left join sales_leads l on l.id = o.lead_id`;

export async function listOffers(): Promise<LeadOffer[]> {
  return (await query(`${OFFER_SELECT} order by o.created_at desc limit 2000`)).map(toOffer);
}

export async function listLeadOffers(leadId: string): Promise<LeadOffer[]> {
  return (await query(`${OFFER_SELECT} where o.lead_id = $1 order by o.created_at desc limit 50`, [leadId])).map(toOffer);
}

export async function getOffer(offerId: string): Promise<LeadOffer | null> {
  const rows = await query(`${OFFER_SELECT} where o.id = $1`, [offerId]);
  return rows[0] ? toOffer(rows[0]) : null;
}

export async function getLeadOffer(leadId: string, offerId: string): Promise<LeadOffer | null> {
  const offer = await getOffer(offerId);
  return offer && offer.leadId === leadId ? offer : null;
}

/** The full stored offer, for turning an accepted offer into a rental. */
export async function getOfferData(offerId: string): Promise<{ data: unknown; rentalId: string | null } | null> {
  const rows = await query<{ data: unknown; rental_id: string | null }>("select data, rental_id from sales_offers where id = $1", [offerId]);
  return rows[0] ? { data: rows[0].data, rentalId: rows[0].rental_id } : null;
}

export async function setOfferStatus(offerId: string, status: string, lostReason: string, rentalId?: string | null): Promise<void> {
  await query(
    `update sales_offers set status = $2, lost_reason = $3,
       decided_at = case when $2 in ('prihvacena', 'odbijena') then now() else null end,
       rental_id = coalesce($4, rental_id)
     where id = $1`,
    [offerId, status, lostReason, rentalId ?? null],
  );
}

/** Counts a client opening the offer link. */
export async function recordOfferView(token: string): Promise<void> {
  await query(
    `update sales_offers set view_count = view_count + 1, first_viewed_at = coalesce(first_viewed_at, now()), last_viewed_at = now()
     where token = $1`,
    [token],
  );
}

export async function createOfferRow(o: {
  leadId: string | null;
  origin?: string;
  internal?: unknown;
  token: string;
  offerNumber: string;
  title: string;
  monthlyRateEur: number;
  rateSuffix: string;
  data: unknown;
  photo: string | null;
  createdBy: string;
}): Promise<LeadOffer> {
  const rows = await query(
    `insert into sales_offers (lead_id, token, offer_number, title, monthly_rate_eur, rate_suffix, data, photo, created_by, origin, internal)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb) returning id`,
    [o.leadId, o.token, o.offerNumber, o.title, o.monthlyRateEur, o.rateSuffix, JSON.stringify(o.data), o.photo, o.createdBy, o.origin ?? "asistent", o.internal ? JSON.stringify(o.internal) : null],
  );
  return (await getOffer(s(rows[0].id)))!;
}

export async function markOfferSent(offerId: string): Promise<void> {
  await query(
    "update sales_offers set sent_at = now(), status = case when status = 'nacrt' then 'poslata' else status end where id = $1",
    [offerId],
  );
}

/** The stored offer behind a public link, or null for an unknown token. */
export async function getOfferByToken(
  token: string,
): Promise<{ data: unknown; photo: string | null; title: string; fileName: string | null; fileOnly: boolean } | null> {
  const rows = await query("select data, photo, title, file_name, file_only from sales_offers where token = $1", [token]);
  const r = rows[0];
  return r
    ? { data: r.data, photo: (r.photo as string | null) ?? null, title: s(r.title), fileName: (r.file_name as string | null) ?? null, fileOnly: Boolean(r.file_only) }
    : null;
}

/** Everything the offer editor shows. */
export async function getOfferContent(offerId: string): Promise<{ data: unknown; photo: string | null; internal: unknown } | null> {
  const rows = await query<{ data: unknown; photo: string | null; internal: unknown }>("select data, photo, internal from sales_offers where id = $1", [offerId]);
  return rows[0] ?? null;
}

/** Saves an edited offer. `photo` undefined keeps the stored photo, null removes it. */
export async function updateOfferContent(
  offerId: string,
  o: { offerNumber: string; title: string; monthlyRateEur: number; rateSuffix: string; data: unknown; photo: string | null | undefined; fileOnly: boolean; internal?: unknown },
): Promise<void> {
  await query(
    `update sales_offers set offer_number = $2, title = $3, monthly_rate_eur = $4, rate_suffix = $5, data = $6::jsonb,
       photo = case when $7 then $8 else photo end, file_only = $9 and file_name is not null,
       internal = coalesce($10::jsonb, internal)
     where id = $1`,
    [offerId, o.offerNumber, o.title, o.monthlyRateEur, o.rateSuffix, JSON.stringify(o.data), o.photo !== undefined, o.photo ?? null, o.fileOnly, o.internal ? JSON.stringify(o.internal) : null],
  );
}

/** Attaches a ready-made file to an offer, or removes it with null. */
export async function setOfferFile(offerId: string, file: { name: string; type: string; data: Buffer } | null): Promise<void> {
  await query(
    `update sales_offers set file_name = $2, file_type = $3, file_data = $4, file_only = file_only and $2::text is not null where id = $1`,
    [offerId, file?.name ?? null, file?.type ?? null, file?.data ?? null],
  );
}

export async function getOfferFile(where: { token: string } | { id: string }): Promise<{ name: string; type: string; data: Buffer } | null> {
  const rows = await query<{ file_name: string | null; file_type: string | null; file_data: Buffer | null }>(
    `select file_name, file_type, file_data from sales_offers where ${"token" in where ? "token" : "id"} = $1`,
    ["token" in where ? where.token : where.id],
  );
  const r = rows[0];
  return r?.file_name && r.file_data ? { name: r.file_name, type: r.file_type ?? "application/octet-stream", data: r.file_data } : null;
}

/* ---------- statistics ---------- */

/** A lead's kind; leads pulled in since the last schema pass have none stored yet. */
const KIND = "coalesce(l.person_kind, case when l.company_name <> '' then 'pravno' else 'fizicko' end)";
const OFFER_KIND = `($2::text is null or exists (select 1 from sales_leads l where l.id = sales_offers.lead_id and ${KIND} = $2))`;

const FUNNEL = (group: string, where: string) => `
  with l as (
    select l.id, l.channel, l.direction, l.lemlist_campaign_name, l.stage, l.last_reply_at, ${KIND} as kind,
      least(l.created_at, (select min(a.created_at) from sales_activities a where a.lead_id = l.id)) as started
    from sales_leads l
  ), o as (
    select lead_id, count(sent_at) as sent, min(created_at) as first_offer,
      coalesce(sum(monthly_rate_eur) filter (where status = 'prihvacena'), 0) as eur
    from sales_offers where lead_id is not null group by lead_id
  )
  select ${group}, count(*) as leads, count(l.last_reply_at) as replied, count(o.lead_id) as offered,
    count(*) filter (where o.sent > 0) as sent, count(*) filter (where l.stage = 'dobijen') as won,
    coalesce(sum(o.eur), 0) as eur,
    avg(extract(epoch from o.first_offer - l.started) / 86400) filter (where o.first_offer is not null) as days_to_offer
  from l left join o on o.lead_id = l.id
  where ($1::timestamptz is null or l.started >= $1) and ($2::text is null or l.kind = $2) ${where}
  group by ${group} order by count(*) desc limit 200`;

function toFunnel(r: Row, key: string): FunnelRow {
  return {
    key: (r[key] as string | null) ?? null,
    direction: (r.direction as string | null) ?? null,
    leads: Number(r.leads),
    replied: Number(r.replied),
    offered: Number(r.offered),
    sent: Number(r.sent),
    won: Number(r.won),
    wonMonthlyEur: Number(r.eur),
    daysToOffer: r.days_to_offer == null ? null : Math.max(0, Number(r.days_to_offer)),
  };
}

/**
 * Sales statistics since `from` (null for everything). A lead counts from its first contact:
 * the earliest lemlist activity, or the day it was entered.
 */
export async function salesStats(from: Date | null, kind: string | null): Promise<SalesStats> {
  const since = [from, kind];
  const [channels, campaigns, offers, lost, origins] = await Promise.all([
    query(FUNNEL("l.channel, l.direction", ""), since),
    query(FUNNEL("l.lemlist_campaign_name", "and l.lemlist_campaign_name is not null"), since),
    query(
      `select count(*) as made, count(sent_at) as sent, count(*) filter (where view_count > 0) as opened,
         count(*) filter (where status = 'prihvacena') as accepted, count(*) filter (where status = 'odbijena') as rejected,
         coalesce(sum(monthly_rate_eur) filter (where status = 'prihvacena'), 0) as eur,
         avg(extract(epoch from decided_at - sent_at) / 86400) filter (where decided_at is not null and sent_at is not null) as days,
         count(*) filter (where status = 'poslata' and sent_at < now() - interval '7 days') as waiting
       from sales_offers where ($1::timestamptz is null or created_at >= $1) and ${OFFER_KIND}`,
      since,
    ),
    query(
      `select lost_reason, count(*) as n from sales_offers
       where status = 'odbijena' and ($1::timestamptz is null or created_at >= $1) and ${OFFER_KIND} group by lost_reason order by count(*) desc`,
      since,
    ),
    query(
      `select case when file_only then 'fajl' else origin end as origin, count(*) as made,
         count(*) filter (where status = 'prihvacena') as accepted
       from sales_offers where ($1::timestamptz is null or created_at >= $1) and ${OFFER_KIND} group by 1 order by count(*) desc`,
      since,
    ),
  ]);
  const o = offers[0] ?? {};
  return {
    channels: channels.map((r) => toFunnel(r, "channel")),
    campaigns: campaigns.map((r) => toFunnel(r, "lemlist_campaign_name")),
    offers: {
      made: Number(o.made ?? 0),
      sent: Number(o.sent ?? 0),
      opened: Number(o.opened ?? 0),
      accepted: Number(o.accepted ?? 0),
      rejected: Number(o.rejected ?? 0),
      acceptedMonthlyEur: Number(o.eur ?? 0),
      daysToDecision: o.days == null ? null : Math.max(0, Number(o.days)),
      waitingOverWeek: Number(o.waiting ?? 0),
    },
    lostReasons: lost.map((r) => ({ reason: s(r.lost_reason) || "Bez razloga", count: Number(r.n) })),
    origins: origins.map((r) => ({ origin: s(r.origin), made: Number(r.made), accepted: Number(r.accepted) })),
  };
}

/* ---------- replies ---------- */

export async function lemlistIds(leadId: string): Promise<{ lemlistLeadId: string | null; contactId: string | null } | null> {
  const rows = await query<{ lemlist_lead_id: string | null; lemlist_contact_id: string | null }>(
    "select lemlist_lead_id, lemlist_contact_id from sales_leads where id = $1",
    [leadId],
  );
  return rows[0] ? { lemlistLeadId: rows[0].lemlist_lead_id, contactId: rows[0].lemlist_contact_id } : null;
}

export async function saveContactId(leadId: string, contactId: string): Promise<void> {
  await query("update sales_leads set lemlist_contact_id = $2 where id = $1", [leadId, contactId]);
}

/** Records the lead's latest reply. `checkedOnly` just notes that lemlist was asked. */
export async function saveLastReply(leadId: string, reply: { at: string; text: string } | null): Promise<void> {
  if (reply) {
    await query(
      `update sales_leads set last_reply_at = $2, last_reply_text = $3, reply_checked_at = now()
       where id = $1 and (last_reply_at is null or last_reply_at <= $2)`,
      [leadId, reply.at, reply.text.slice(0, 4000)],
    );
  }
  await query("update sales_leads set reply_checked_at = now() where id = $1", [leadId]);
}

/** Messages kept in the panel itself, for leads or sends that do not go through lemlist. */
export async function listLocalMessages(leadId: string): Promise<LeadMessage[]> {
  const rows = await query("select * from sales_messages where lead_id = $1 order by created_at limit 500", [leadId]);
  return rows.map((r) => ({
    id: String(r.id),
    fromLead: Boolean(r.from_lead),
    channel: r.channel === "linkedin" ? "linkedin" : r.channel === "email" ? "email" : "other",
    createdAt: iso(r.created_at) ?? "",
    subject: (r.subject as string | null) ?? null,
    text: String(r.body),
    sender: (r.author as string) || null,
    via: r.via === "microsoft" ? "microsoft" : "rucno",
  }));
}

export async function addLocalMessage(m: {
  leadId: string;
  fromLead?: boolean;
  channel?: string;
  via: string;
  subject?: string | null;
  body: string;
  author?: string;
}): Promise<void> {
  await query(
    "insert into sales_messages (lead_id, from_lead, channel, via, subject, body, author) values ($1, $2, $3, $4, $5, $6, $7)",
    [m.leadId, m.fromLead ?? false, m.channel ?? "email", m.via, m.subject ?? null, m.body.slice(0, 20_000), m.author ?? ""],
  );
  if (!m.fromLead) await query("update sales_leads set last_activity_at = now(), last_activity_type = 'emailsSent' where id = $1", [m.leadId]);
}

/** Leads with a reply activity newer than the last time their conversation was read. */
export async function leadsNeedingReplyText(limit: number): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `select l.id from sales_leads l
     join lateral (
       select max(a.created_at) as at from sales_activities a
       where a.lead_id = l.id and a.type in ('emailsReplied', 'linkedinReplied')
     ) r on r.at is not null
     where l.lemlist_lead_id is not null and (l.reply_checked_at is null or l.reply_checked_at < r.at)
     order by r.at desc limit $1`,
    [limit],
  );
  return rows.map((r) => r.id);
}

/** Leads that came in through lemlist are outbound; called after every pull and webhook event. */
export async function fillLemlistSource(): Promise<void> {
  await query(
    `update sales_leads set
       channel = case when lemlist_state like 'linkedin%' then 'lemlist_linkedin' else 'lemlist_email' end,
       direction = 'outbound'
     where channel is null and source = 'lemlist'`,
  );
}
