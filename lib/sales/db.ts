import { Pool, type QueryResultRow } from "pg";

/** Vercel's Postgres integrations (Neon) set DATABASE_URL; older ones set POSTGRES_URL. */
export function databaseUrl(): string | null {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || null;
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("Baza podataka nije povezana (DATABASE_URL nije podešen).");
  }
}

const globalForDb = globalThis as unknown as { salesPool?: Pool; salesSchema?: Promise<void> };

function pool(): Pool {
  const url = databaseUrl();
  if (!url) throw new DatabaseNotConfiguredError();
  if (!globalForDb.salesPool) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    globalForDb.salesPool = new Pool({
      connectionString: url,
      max: 3,
      ssl: local || /sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: true },
    });
  }
  return globalForDb.salesPool;
}

const SCHEMA = `
create table if not exists sales_clients (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'pravno',
  name text not null,
  pib text not null default '',
  mb text not null default '',
  contact_person text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists sales_leads (
  id uuid primary key default gen_random_uuid(),
  email text,
  first_name text not null default '',
  last_name text not null default '',
  company_name text not null default '',
  job_title text not null default '',
  phone text not null default '',
  linkedin_url text not null default '',
  source text not null default 'manual',
  stage text not null default 'novi',
  stage_manual boolean not null default false,
  notes text not null default '',
  client_id uuid references sales_clients(id) on delete set null,
  lemlist_lead_id text unique,
  lemlist_contact_id text,
  lemlist_campaign_id text,
  lemlist_campaign_name text,
  lemlist_state text,
  email_status text,
  last_activity_at timestamptz,
  last_activity_type text,
  sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_leads_email_idx on sales_leads (lower(email));
create index if not exists sales_leads_stage_idx on sales_leads (stage);

create table if not exists sales_activities (
  id text primary key,
  lead_id uuid not null references sales_leads(id) on delete cascade,
  type text not null,
  campaign_name text,
  subject text,
  created_at timestamptz not null
);
create index if not exists sales_activities_lead_idx on sales_activities (lead_id, created_at desc);
create index if not exists sales_activities_created_idx on sales_activities (created_at desc);

create table if not exists sales_rentals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references sales_clients(id) on delete cascade,
  rental_type text not null default 'car_subscription',
  status text not null default 'priprema',
  vehicle text not null default '',
  plate text not null default '',
  vin text not null default '',
  start_date date,
  end_date date,
  term_months integer,
  monthly_rate_eur numeric(12,2),
  deposit_eur numeric(12,2),
  contracted_km integer,
  package_name text not null default '',
  offer_number text not null default '',
  contract_number text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_rentals_client_idx on sales_rentals (client_id);

-- Vehicle follow-up for a rental: service, registration, tyres, insurance.
alter table sales_rentals add column if not exists current_km integer;
alter table sales_rentals add column if not exists km_updated_on date;
alter table sales_rentals add column if not exists registration_expires date;
alter table sales_rentals add column if not exists kasko_expires date;
alter table sales_rentals add column if not exists service_place text not null default '';
alter table sales_rentals add column if not exists service_interval_km integer;
alter table sales_rentals add column if not exists service_interval_months integer;
alter table sales_rentals add column if not exists last_service_date date;
alter table sales_rentals add column if not exists last_service_km integer;
alter table sales_rentals add column if not exists tires_on text not null default '';
alter table sales_rentals add column if not exists tire_place text not null default '';
alter table sales_rentals add column if not exists tire_hotel text not null default '';
alter table sales_rentals add column if not exists tire_stored text not null default '';

create table if not exists sales_rental_events (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references sales_rentals(id) on delete cascade,
  kind text not null,
  event_date date not null,
  km integer,
  place text not null default '',
  cost_eur numeric(12,2),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists sales_rental_events_rental_idx on sales_rental_events (rental_id, event_date desc);

-- Where the lead first came from. Leads pulled from lemlist campaigns are outbound by definition.
alter table sales_leads add column if not exists channel text;
alter table sales_leads add column if not exists direction text;
update sales_leads set
  channel = case when lemlist_state like 'linkedin%' then 'lemlist_linkedin' else 'lemlist_email' end,
  direction = 'outbound'
where channel is null and source = 'lemlist';

-- The lead's latest reply, kept for the list; the full conversation is read from lemlist on demand.
alter table sales_leads add column if not exists last_reply_at timestamptz;
alter table sales_leads add column if not exists last_reply_text text;
alter table sales_leads add column if not exists reply_checked_at timestamptz;

-- Offers made for a lead. The token opens the client-facing page without a login.
create table if not exists sales_offers (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references sales_leads(id) on delete set null,
  token text not null unique,
  offer_number text not null default '',
  title text not null default '',
  monthly_rate_eur numeric(12,2),
  rate_suffix text not null default '',
  data jsonb not null,
  photo text,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists sales_offers_lead_idx on sales_offers (lead_id, created_at desc);

-- Offer follow-up: status, how often the client opened the link, and the outcome.
alter table sales_offers add column if not exists status text not null default 'nacrt';
alter table sales_offers add column if not exists view_count integer not null default 0;
alter table sales_offers add column if not exists first_viewed_at timestamptz;
alter table sales_offers add column if not exists last_viewed_at timestamptz;
alter table sales_offers add column if not exists decided_at timestamptz;
alter table sales_offers add column if not exists lost_reason text not null default '';
alter table sales_offers add column if not exists rental_id uuid references sales_rentals(id) on delete set null;
update sales_offers set status = 'poslata' where status = 'nacrt' and sent_at is not null;

-- Offers written by hand or sent as a ready-made file.
alter table sales_offers add column if not exists origin text not null default 'asistent';
alter table sales_offers add column if not exists file_name text;
alter table sales_offers add column if not exists file_type text;
alter table sales_offers add column if not exists file_data bytea;
alter table sales_offers add column if not exists file_only boolean not null default false;

-- Natural person or legal entity. Leads with a company name start as legal entities.
alter table sales_leads add column if not exists person_kind text;
update sales_leads set person_kind = case when company_name <> '' then 'pravno' else 'fizicko' end where person_kind is null;

-- Due diligence on the lead. Entered by hand until the Checkpoint integration fills it in.
alter table sales_leads add column if not exists dd_status text not null default 'nije_uradjen';
alter table sales_leads add column if not exists dd_checks jsonb not null default '{}'::jsonb;
alter table sales_leads add column if not exists dd_note text not null default '';
alter table sales_leads add column if not exists dd_reference text not null default '';
alter table sales_leads add column if not exists dd_source text not null default 'rucno';
alter table sales_leads add column if not exists dd_checked_at timestamptz;
alter table sales_leads add column if not exists dd_checked_by text not null default '';

-- Internal cost build-up of an offer. Never part of what the client sees.
alter table sales_offers add column if not exists internal jsonb;

-- Messages sent or noted outside lemlist: a connected Microsoft mailbox, or the seller's own mail program.
-- An imported shared inbox will write the lead's replies here too.
create table if not exists sales_messages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references sales_leads(id) on delete cascade,
  from_lead boolean not null default false,
  channel text not null default 'email',
  via text not null default 'rucno',
  subject text,
  body text not null,
  author text not null default '',
  external_id text unique,
  created_at timestamptz not null default now()
);
create index if not exists sales_messages_lead_idx on sales_messages (lead_id, created_at);
alter table sales_leads add column if not exists lemlist_paused boolean not null default false;

create table if not exists sales_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
`;

/** Creates the tables on first use, so a fresh database needs no manual setup. */
function ensureSchema(): Promise<void> {
  if (!globalForDb.salesSchema) {
    globalForDb.salesSchema = pool()
      // The advisory lock keeps two cold starts from racing on "create table if not exists".
      .connect()
      .then(async (client) => {
        // One transaction with a transaction-level lock: a pooled connection (Neon's pooler hands out a different
        // backend per transaction) can strand a session-level lock, and every later cold start then waits on it forever.
        try {
          await client.query("begin");
          await client.query("set local lock_timeout = '20s'");
          await client.query("select pg_advisory_xact_lock(7241127)");
          await client.query(SCHEMA);
          await client.query("commit");
        } catch (err) {
          await client.query("rollback").catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      })
      .catch((err) => {
        globalForDb.salesSchema = undefined;
        throw err;
      });
  }
  return globalForDb.salesSchema;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureSchema();
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function getState<T>(key: string): Promise<T | null> {
  const rows = await query<{ value: T }>("select value from sales_state where key = $1", [key]);
  return rows[0]?.value ?? null;
}

export async function setState(key: string, value: unknown): Promise<void> {
  await query(
    `insert into sales_state (key, value) values ($1, $2::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}
