/** Shared between the server and the browser. Keep it free of server-only imports. */

export const LEAD_STAGES = [
  { id: "novi", label: "Novi", tone: "slate" },
  { id: "kontaktiran", label: "Kontaktiran", tone: "blue" },
  { id: "zainteresovan", label: "Zainteresovan", tone: "amber" },
  { id: "ponuda", label: "Ponuda poslata", tone: "violet" },
  { id: "pregovori", label: "Pregovori", tone: "orange" },
  { id: "dobijen", label: "Dobijen", tone: "green" },
  { id: "izgubljen", label: "Izgubljen", tone: "red" },
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number]["id"];
export const isLeadStage = (v: unknown): v is LeadStage => LEAD_STAGES.some((s) => s.id === v);

/** Where a lead first came from. Set once, at first contact, so the statistics stay true. */
export const LEAD_CHANNELS = [
  { id: "lemlist_email", label: "lemlist email" },
  { id: "lemlist_linkedin", label: "lemlist LinkedIn" },
  { id: "website", label: "Sajt" },
  { id: "email", label: "Direktan email" },
  { id: "phone", label: "Telefon" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "referral", label: "Preporuka" },
  { id: "event", label: "Sajam / događaj" },
  { id: "other", label: "Ostalo" },
] as const;
export type LeadChannel = (typeof LEAD_CHANNELS)[number]["id"];
export const isLeadChannel = (v: unknown): v is LeadChannel => LEAD_CHANNELS.some((s) => s.id === v);
export const channelLabel = (v: string | null | undefined) => LEAD_CHANNELS.find((c) => c.id === v)?.label ?? "Nepoznat izvor";

/** Inbound: the lead contacted BizRent first. Outbound: BizRent reached out first. */
export const LEAD_DIRECTIONS = [
  { id: "inbound", label: "Dolazni", tone: "green" },
  { id: "outbound", label: "Odlazni", tone: "blue" },
] as const;
export type LeadDirection = (typeof LEAD_DIRECTIONS)[number]["id"];
export const isLeadDirection = (v: unknown): v is LeadDirection => LEAD_DIRECTIONS.some((s) => s.id === v);

export const RENTAL_TYPES = [
  { id: "car_subscription", label: "Car Subscription" },
  { id: "lease_to_own", label: "Lease to Own" },
  { id: "business_rent", label: "Business Rent" },
  { id: "rent_a_car", label: "Rent a Car" },
] as const;
export type SalesRentalType = (typeof RENTAL_TYPES)[number]["id"];
export const isRentalType = (v: unknown): v is SalesRentalType => RENTAL_TYPES.some((s) => s.id === v);

export const RENTAL_STATUSES = [
  { id: "priprema", label: "U pripremi", tone: "slate" },
  { id: "aktivan", label: "Aktivan", tone: "green" },
  { id: "zavrsen", label: "Završen", tone: "blue" },
  { id: "otkazan", label: "Otkazan", tone: "red" },
] as const;
export type RentalStatus = (typeof RENTAL_STATUSES)[number]["id"];
export const isRentalStatus = (v: unknown): v is RentalStatus => RENTAL_STATUSES.some((s) => s.id === v);

export const TIRE_SETS = [
  { id: "", label: "Nije uneto" },
  { id: "letnje", label: "Letnje" },
  { id: "zimske", label: "Zimske" },
  { id: "sve_sezone", label: "Za sve sezone" },
] as const;
export type TireSet = (typeof TIRE_SETS)[number]["id"];
export const isTireSet = (v: unknown): v is TireSet => TIRE_SETS.some((s) => s.id === v);

export const EVENT_KINDS = [
  { id: "servis", label: "Servis", tone: "blue" },
  { id: "registracija", label: "Registracija", tone: "violet" },
  { id: "gume", label: "Zamena guma", tone: "amber" },
  { id: "kasko", label: "Kasko", tone: "green" },
  { id: "ostalo", label: "Ostalo", tone: "slate" },
] as const;
export type RentalEventKind = (typeof EVENT_KINDS)[number]["id"];
export const isEventKind = (v: unknown): v is RentalEventKind => EVENT_KINDS.some((s) => s.id === v);

/** One entry in a rental's log: a service done, a registration, a tyre change. */
export interface RentalEvent {
  id: string;
  rentalId: string;
  kind: RentalEventKind;
  date: string;
  km: number | null;
  place: string;
  costEur: number | null;
  note: string;
}

export const CLIENT_KINDS = [
  { id: "pravno", label: "Pravno lice" },
  { id: "preduzetnik", label: "Preduzetnik" },
  { id: "fizicko", label: "Fizičko lice" },
] as const;
export type ClientKind = (typeof CLIENT_KINDS)[number]["id"];
export const isClientKind = (v: unknown): v is ClientKind => CLIENT_KINDS.some((s) => s.id === v);

/** Natural person or legal entity: the top-level split of leads, offers and statistics. */
export const PERSON_KINDS = [
  { id: "pravno", label: "Pravno lice", short: "Pravno", tone: "violet" },
  { id: "fizicko", label: "Fizičko lice", short: "Fizičko", tone: "orange" },
] as const;
export type PersonKind = (typeof PERSON_KINDS)[number]["id"];
export const isPersonKind = (v: unknown): v is PersonKind => PERSON_KINDS.some((s) => s.id === v);

export const DD_STATUSES = [
  { id: "nije_uradjen", label: "DD nije urađen", short: "Nije urađen", tone: "slate" },
  { id: "u_toku", label: "DD u toku", short: "U toku", tone: "amber" },
  { id: "prosao", label: "DD prošao", short: "Prošao", tone: "green" },
  { id: "nije_prosao", label: "DD nije prošao", short: "Nije prošao", tone: "red" },
] as const;
export type DdStatus = (typeof DD_STATUSES)[number]["id"];
export const isDdStatus = (v: unknown): v is DdStatus => DD_STATUSES.some((s) => s.id === v);

/** What is checked in a due diligence, by kind of person. The ids are stored; the labels can change. */
export const DD_CHECKS: Record<PersonKind, { id: string; label: string }[]> = {
  pravno: [
    { id: "apr", label: "APR: status društva, zastupnik, delatnost" },
    { id: "blokada", label: "NBS: račun nije u blokadi" },
    { id: "bonitet", label: "Bonitet i finansijski izveštaji" },
    { id: "vlasnik", label: "Stvarni vlasnik" },
    { id: "sporovi", label: "Sporovi i prinudna naplata" },
  ],
  fizicko: [
    { id: "identitet", label: "Identitet (lična karta ili pasoš)" },
    { id: "vozacka", label: "Važeća vozačka dozvola" },
    { id: "kreditni_biro", label: "Kreditni biro i zaduženost" },
    { id: "prihodi", label: "Zaposlenje i prihodi" },
    { id: "naplata", label: "Prinudna naplata" },
  ],
};

export interface Lead {
  id: string;
  personKind: PersonKind;
  ddStatus: DdStatus;
  /** Ids from DD_CHECKS that are ticked. */
  ddChecks: string[];
  ddNote: string;
  /** Report or case number at the checking service. */
  ddReference: string;
  /** "rucno" when typed in, "checkpoint" when the integration filled it in. */
  ddSource: string;
  ddCheckedAt: string | null;
  ddCheckedBy: string;
  email: string | null;
  firstName: string;
  lastName: string;
  companyName: string;
  jobTitle: string;
  phone: string;
  linkedinUrl: string;
  source: "lemlist" | "manual";
  channel: LeadChannel | null;
  direction: LeadDirection | null;
  stage: LeadStage;
  /** True once someone set the stage by hand; the sync then leaves it alone. */
  stageManual: boolean;
  notes: string;
  clientId: string | null;
  clientName: string | null;
  lemlistLeadId: string | null;
  lemlistCampaignId: string | null;
  lemlistCampaignName: string | null;
  /** lemlist's own state for the lead, e.g. emailsOpened. */
  lemlistState: string | null;
  /** True while the lead's automatic lemlist steps are paused from the panel. */
  lemlistPaused: boolean;
  emailStatus: string | null;
  lastActivityAt: string | null;
  lastActivityType: string | null;
  /** The lead's latest reply, as plain text. */
  lastReplyAt: string | null;
  lastReplyText: string | null;
  /** Set when the last push of an edit to lemlist failed. */
  syncError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadActivity {
  id: string;
  type: string;
  createdAt: string;
  campaignName: string | null;
  subject: string | null;
}

/** One message of the conversation with a lead, read from lemlist. */
export interface LeadMessage {
  id: string;
  /** True when the lead wrote it, false when BizRent sent it. */
  fromLead: boolean;
  channel: "email" | "linkedin" | "other";
  createdAt: string;
  subject: string | null;
  text: string;
  sender: string | null;
  /** How it travelled: lemlist, a connected Microsoft mailbox, or the seller's own mail program. */
  via?: MessageVia;
}

export type MessageVia = "lemlist" | "microsoft" | "rucno";

/** What the panel can do for a lead right now. */
export interface SendRoutes {
  /** "mailto" opens the seller's own mail program with the text ready. */
  email: "lemlist" | "microsoft" | "mailto" | null;
  linkedin: boolean;
  /** True when lemlist marks (interested, pause) apply to this lead. */
  lemlist: boolean;
  /** True once a Microsoft mailbox is connected to the panel. */
  microsoftReady: boolean;
}

export const OFFER_STATUSES = [
  { id: "nacrt", label: "Nacrt", tone: "slate" },
  { id: "poslata", label: "Poslata", tone: "violet" },
  { id: "prihvacena", label: "Prihvaćena", tone: "green" },
  { id: "odbijena", label: "Odbijena", tone: "red" },
] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number]["id"];
export const isOfferStatus = (v: unknown): v is OfferStatus => OFFER_STATUSES.some((s) => s.id === v);

export const LOST_REASONS = ["Cena", "Vozilo", "Rok isporuke", "Konkurencija", "Odustao od najma", "Bez odgovora", "Drugo"] as const;

/** An offer saved for a lead. */
/** How an offer was made: by the assistant, typed in the editor, or a ready-made file. */
export const OFFER_ORIGINS = [
  { id: "asistent", label: "Asistent" },
  { id: "rucno", label: "Ručno" },
] as const;

/** Files that can be attached to an offer, by extension. */
export const OFFER_FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};
export const OFFER_FILE_MAX_BYTES = 4_000_000;

export interface LeadOffer {
  origin: string;
  /** Name of the attached ready-made file, if any. */
  fileName: string | null;
  /** The client sees only the attached file, not the offer page. */
  fileOnly: boolean;
  status: OfferStatus;
  /** How many times the client opened the offer link. */
  viewCount: number;
  lastViewedAt: string | null;
  decidedAt: string | null;
  lostReason: string;
  leadId: string | null;
  leadName: string;
  companyName: string;
  channel: string | null;
  direction: string | null;
  personKind: PersonKind | null;
  ddStatus: DdStatus | null;
  id: string;
  token: string;
  offerNumber: string;
  title: string;
  monthlyRateEur: number | null;
  rateSuffix: string;
  createdBy: string;
  createdAt: string;
  sentAt: string | null;
}

export interface Client {
  id: string;
  kind: ClientKind;
  name: string;
  pib: string;
  mb: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  leadId: string | null;
  activeRentals: number;
  totalRentals: number;
  monthlyEur: number;
  createdAt: string;
  updatedAt: string;
}

export interface Rental {
  id: string;
  clientId: string;
  clientName: string;
  rentalType: SalesRentalType;
  status: RentalStatus;
  vehicle: string;
  plate: string;
  vin: string;
  startDate: string | null;
  endDate: string | null;
  termMonths: number | null;
  monthlyRateEur: number | null;
  depositEur: number | null;
  contractedKm: number | null;
  packageName: string;
  offerNumber: string;
  contractNumber: string;
  notes: string;
  /** Odometer at the last reading, and the day it was read. */
  currentKm: number | null;
  kmUpdatedOn: string | null;
  registrationExpires: string | null;
  kaskoExpires: string | null;
  /** Where the car goes for service. */
  servicePlace: string;
  serviceIntervalKm: number | null;
  serviceIntervalMonths: number | null;
  lastServiceDate: string | null;
  lastServiceKm: number | null;
  /** The set currently on the car. */
  tiresOn: TireSet;
  /** Where the tyres get changed. */
  tirePlace: string;
  /** The tyre hotel keeping the other set, and what exactly is stored there. */
  tireHotel: string;
  tireStored: string;
  createdAt: string;
  updatedAt: string;
}

export interface LemlistCampaign {
  id: string;
  name: string;
  status: string;
}

export interface SyncStatus {
  configured: boolean;
  lastRunAt: string | null;
  lastOk: boolean | null;
  lastMessage: string | null;
  webhookActive: boolean;
}

export interface Overview {
  stageCounts: Record<LeadStage, number>;
  /** Leads per channel and direction, with how many replied and how many were won. */
  sources: { channel: string | null; direction: string | null; leads: number; replied: number; won: number }[];
  leadsTotal: number;
  clientsTotal: number;
  rentalsActive: number;
  monthlyActiveEur: number;
  /** Active rentals ending within 60 days. */
  expiring: Rental[];
  recentActivities: (LeadActivity & { leadId: string; leadName: string })[];
  campaigns: LemlistCampaign[];
  sync: SyncStatus;
}

/** Readable names for the lemlist activity and state codes the team is likely to see. */
const ACTIVITY_LABELS: Record<string, string> = {
  emailsSent: "Email poslat",
  emailsOpened: "Email otvoren",
  emailsClicked: "Klik na link",
  emailsReplied: "Odgovorio na email",
  emailsBounced: "Email odbijen",
  emailsFailed: "Slanje nije uspelo",
  emailsUnsubscribed: "Odjavio se",
  emailsInterested: "Zainteresovan (email)",
  emailsNotInterested: "Nije zainteresovan (email)",
  linkedinVisitDone: "Poseta LinkedIn profilu",
  linkedinInviteDone: "LinkedIn poziv poslat",
  linkedinInviteAccepted: "LinkedIn poziv prihvaćen",
  linkedinSent: "LinkedIn poruka poslata",
  linkedinOpened: "LinkedIn poruka otvorena",
  linkedinReplied: "Odgovorio na LinkedIn-u",
  linkedinInterested: "Zainteresovan (LinkedIn)",
  linkedinNotInterested: "Nije zainteresovan (LinkedIn)",
  aircallDone: "Poziv obavljen",
  aircallInterested: "Zainteresovan (poziv)",
  aircallNotInterested: "Nije zainteresovan (poziv)",
  manualInterested: "Označen kao zainteresovan",
  manualNotInterested: "Označen kao nezainteresovan",
  meetingBooked: "Zakazan sastanak",
  whatsappMessageSent: "WhatsApp poruka poslata",
  whatsappReplied: "Odgovorio na WhatsApp-u",
  smsSent: "SMS poslat",
  smsReplied: "Odgovorio na SMS",
  outOfOffice: "Automatski odgovor (odsutan)",
  paused: "Pauziran",
  resumed: "Nastavljen",
  stopped: "Zaustavljen",
  imported: "Uvezen",
  scanned: "Skeniran",
  skipped: "Preskočen",
  reviewed: "Pregledan",
  contacted: "Kontaktiran",
  hooked: "Otvorio poruku",
  attracted: "Kliknuo",
  warmed: "Odgovorio",
  interested: "Zainteresovan",
  notInterested: "Nije zainteresovan",
};
export const activityLabel = (type: string | null | undefined): string =>
  type ? (ACTIVITY_LABELS[type] ?? type) : "";

export const leadName = (l: Pick<Lead, "firstName" | "lastName" | "email" | "companyName">): string =>
  [l.firstName, l.lastName].filter(Boolean).join(" ") || l.email || l.companyName || "Bez imena";

/** One row of the sales funnel: leads from one source and how far they got. */
export interface FunnelRow {
  /** Channel id or campaign name, depending on the table. */
  key: string | null;
  direction: string | null;
  leads: number;
  replied: number;
  /** Leads that got at least one offer. */
  offered: number;
  /** Leads that were sent at least one offer. */
  sent: number;
  won: number;
  /** Monthly rate of the accepted offers. */
  wonMonthlyEur: number;
  /** Average days from the first contact with the lead to the first offer. */
  daysToOffer: number | null;
}

export interface SalesStats {
  channels: FunnelRow[];
  campaigns: FunnelRow[];
  offers: {
    made: number;
    sent: number;
    opened: number;
    accepted: number;
    rejected: number;
    acceptedMonthlyEur: number;
    /** Average days from sending an offer to its outcome. */
    daysToDecision: number | null;
    /** Sent more than 7 days ago and still without an outcome. */
    waitingOverWeek: number;
  };
  lostReasons: { reason: string; count: number }[];
  origins: { origin: string; made: number; accepted: number }[];
}
