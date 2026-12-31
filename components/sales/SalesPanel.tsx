"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CLIENT_KINDS,
  LEAD_CHANNELS,
  LEAD_DIRECTIONS,
  LEAD_STAGES,
  DD_STATUSES,
  PERSON_KINDS,
  channelLabel,
  RENTAL_STATUSES,
  RENTAL_TYPES,
  TIRE_SETS,
  activityLabel,
  leadName,
  type Client,
  type Lead,
  type LeadOffer,
  type Overview,
  type Rental,
} from "@/lib/sales/types";
import { deadlineText, isTracked, rentalDeadlines, urgency, type Deadline, type DeadlineKind } from "@/lib/sales/deadlines";
import ClientDrawer from "./ClientDrawer";
import LeadConversation from "./LeadConversation";
import LeadDrawer from "./LeadDrawer";
import OffersTab from "./OffersTab";
import RentalDrawer from "./RentalDrawer";
import StatsTab from "./StatsTab";
import { LEVEL_TEXT, LEVEL_TONE, Badge, DdBadge, KindBadge, Empty, api, eur, fmtDate, fmtDateTime, controlClass, primaryButton, rowClass, secondaryButton, tableWrap, td, th } from "./ui";

type Tab = "overview" | "leads" | "inbox" | "offers" | "stats" | "clients" | "rentals" | "deadlines";
/** In the order a seller works: new leads, their conversations, offers, then the rest. `icon` is an SVG path. */
const TABS: { id: Tab; label: string; icon: string; primary?: boolean }[] = [
  { id: "leads", label: "Leadovi", primary: true, icon: "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.2a3.25 3.25 0 0 1 0 6.1" },
  { id: "inbox", label: "Razgovori", primary: true, icon: "M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12Z" },
  { id: "offers", label: "Ponude", primary: true, icon: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h4" },
  { id: "clients", label: "Klijenti", icon: "M4 20V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v14M15 10h3a2 2 0 0 1 2 2v8M3 20h18M8 8h3M8 12h3M8 16h3" },
  { id: "rentals", label: "Najmovi", icon: "M5 16l1.3-5.2A2 2 0 0 1 8.2 9.3h7.6a2 2 0 0 1 1.9 1.5L19 16M4 16h16v3H4v-3ZM7.5 19v1.5M16.5 19v1.5" },
  { id: "deadlines", label: "Rokovi", primary: true, icon: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" },
  { id: "stats", label: "Statistika", icon: "M5 20V11M12 20V4M19 20v-6" },
  { id: "overview", label: "Pregled", icon: "M4 5h7v7H4V5ZM13 5h7v4h-7V5ZM13 11h7v8h-7v-8ZM4 14h7v5H4v-5Z" },
];

function NavIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={path} />
    </svg>
  );
}

type Segment = "novi" | "odgovorili" | "svi";

/** How long ago, in the few words a list row has room for. */
function ago(value: string | null): string {
  if (!value) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `pre ${Math.max(1, minutes)} min`;
  if (minutes < 60 * 24) return `pre ${Math.round(minutes / 60)} h`;
  if (minutes < 60 * 24 * 14) return `pre ${Math.round(minutes / 1440)} d`;
  return fmtDate(value);
}

const DEADLINE_COLUMNS: { kind: DeadlineKind; label: string }[] = [
  { kind: "servis", label: "Servis" },
  { kind: "registracija", label: "Registracija" },
  { kind: "gume", label: "Gume" },
  { kind: "kasko", label: "Kasko" },
  { kind: "ugovor", label: "Kraj ugovora" },
];

function DeadlineCell({ deadline, detail }: { deadline?: Deadline; detail?: string }) {
  return (
    <td className={td}>
      {deadline ? (
        <div className={LEVEL_TEXT[deadline.level]}>
          {deadline.dueDate ? fmtDate(deadline.dueDate) : deadlineText(deadline)}
          {deadline.dueDate && <div className="text-xs font-normal">{deadlineText(deadline)}</div>}
        </div>
      ) : (
        <span className="text-ink-muted">nije uneto</span>
      )}
      {detail && <div className="mt-0.5 text-xs text-ink-muted">{detail}</div>}
    </td>
  );
}

type Open =
  | { kind: "lead"; id: string | null; offerId?: string }
  | { kind: "client"; id: string | null }
  | { kind: "rental"; id: string | null; clientId?: string }
  | null;

const matches = (query: string, ...values: (string | null | undefined)[]) => {
  const q = query.trim().toLowerCase();
  return !q || values.some((v) => v?.toLowerCase().includes(q));
};

export default function SalesPanel() {
  const [tab, setTab] = useState<Tab>("leads");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [offers, setOffers] = useState<LeadOffer[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [loadError, setLoadError] = useState<{ text: string; noDatabase: boolean } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [directionFilter, setDirectionFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [ddFilter, setDdFilter] = useState("");
  const [segment, setSegment] = useState<Segment>("novi");
  const [showFilters, setShowFilters] = useState(false);
  const [inboxLeadId, setInboxLeadId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [rentalStatusFilter, setRentalStatusFilter] = useState("");

  const reload = useCallback(async () => {
    try {
      const [o, l, c, r, f] = await Promise.all([
        api<Overview>("/api/sales/overview"),
        api<{ leads: Lead[] }>("/api/sales/leads"),
        api<{ clients: Client[] }>("/api/sales/clients"),
        api<{ rentals: Rental[] }>("/api/sales/rentals"),
        api<{ offers: LeadOffer[] }>("/api/sales/offers"),
      ]);
      setOffers(f.offers);
      setOverview(o);
      setLeads(l.leads);
      setClients(c.clients);
      setRentals(r.rentals);
      setLoadError(null);
    } catch (err) {
      const e = err as Error & { code?: string };
      setLoadError({ text: e.message, noDatabase: e.code === "no_database" });
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    // Coming back from the offer assistant: /sales?lead=<id>&offer=<id> opens that lead with the email ready.
    const params = new URLSearchParams(window.location.search);
    const leadId = params.get("lead");
    if (leadId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTab("leads");
      setOpen({ kind: "lead", id: leadId, offerId: params.get("offer") ?? undefined });
      window.history.replaceState(null, "", "/sales");
    } else if (params.get("tab") === "offers") {
      setTab("offers");
      window.history.replaceState(null, "", "/sales");
    }
  }, []);

  useEffect(() => {
    // Data is fetched after mount; state is set only once the requests resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  async function sync() {
    setSyncing(true);
    setSyncNote(null);
    try {
      const result = await api<{ ok: boolean; message: string }>("/api/lemlist/sync", "POST");
      setSyncNote({ ok: result.ok, text: result.message });
      await reload();
    } catch (err) {
      setSyncNote({ ok: false, text: err instanceof Error ? err.message : "Sinhronizacija nije uspela." });
    } finally {
      setSyncing(false);
    }
  }

  const repliedCount = useMemo(() => leads.filter((l) => l.lastReplyAt).length, [leads]);
  const campaignNames = useMemo(
    () => [...new Set(leads.map((l) => l.lemlistCampaignName).filter((n): n is string => Boolean(n)))].sort(),
    [leads],
  );
  const shownLeads = leads.filter(
    (l) =>
      (!stageFilter || l.stage === stageFilter) &&
      (!campaignFilter || l.lemlistCampaignName === campaignFilter) &&
      (!channelFilter || (l.channel ?? "none") === channelFilter) &&
      (!directionFilter || l.direction === directionFilter) &&
      (!kindFilter || l.personKind === kindFilter) &&
      (!ddFilter || l.ddStatus === ddFilter) &&
      (segment === "svi" || (segment === "novi" ? l.stage === "novi" : Boolean(l.lastReplyAt))) &&
      matches(search, l.lastReplyText, l.firstName, l.lastName, `${l.firstName} ${l.lastName}`, l.email, l.companyName, l.phone),
  );
  // New leads show newest first; replies show the latest reply first.
  const orderedLeads =
    segment === "novi"
      ? [...shownLeads].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : segment === "odgovorili"
        ? [...shownLeads].sort((a, b) => (b.lastReplyAt ?? "").localeCompare(a.lastReplyAt ?? ""))
        : shownLeads;
  const newCount = useMemo(() => leads.filter((l) => l.stage === "novi").length, [leads]);
  const activeFilters = [stageFilter, campaignFilter, channelFilter, directionFilter, kindFilter, ddFilter].filter(Boolean).length;
  const conversations = useMemo(
    () => leads.filter((l) => l.lastReplyAt).sort((a, b) => (b.lastReplyAt ?? "").localeCompare(a.lastReplyAt ?? "")),
    [leads],
  );
  const shownConversations = conversations.filter((l) =>
    matches(search, l.lastReplyText, l.firstName, l.lastName, `${l.firstName} ${l.lastName}`, l.email, l.companyName),
  );
  const inboxLead = shownConversations.find((l) => l.id === inboxLeadId) ?? shownConversations[0] ?? null;
  const shownClients = clients.filter((c) => matches(search, c.name, c.contactPerson, c.email, c.pib, c.phone));
  const shownRentals = rentals.filter(
    (r) =>
      (!rentalStatusFilter || r.status === rentalStatusFilter) &&
      matches(search, r.vehicle, r.clientName, r.plate, r.contractNumber, r.offerNumber),
  );

  // One row per tracked rental, most urgent first.
  const tracked = useMemo(
    () =>
      rentals
        .filter(isTracked)
        .map((r) => {
          const deadlines = rentalDeadlines(r);
          return { rental: r, deadlines, worst: Math.min(1e9, ...deadlines.map(urgency)) };
        })
        .sort((a, b) => a.worst - b.worst),
    [rentals],
  );
  const dueSoon = tracked
    .flatMap((t) => t.deadlines.filter((d) => d.level !== "ok").map((d) => ({ ...d, rental: t.rental })))
    .sort((a, b) => urgency(a) - urgency(b));
  const shownTracked = tracked.filter((t) => matches(search, t.rental.vehicle, t.rental.clientName, t.rental.plate));

  if (!loaded) return <div className="p-8 text-center text-sm text-ink-muted">Učitavam…</div>;
  if (loadError && !overview) {
    return (
      <div className="mx-auto mt-10 max-w-xl rounded-card border border-line bg-white p-6">
        <h2 className="text-lg font-bold">{loadError.noDatabase ? "Baza podataka još nije povezana" : "Panel nije dostupan"}</h2>
        <p className="mt-2 text-sm text-ink-muted">
          {loadError.noDatabase
            ? "U Vercel-u otvorite Storage, izaberite Neon bazu i povežite je sa projektom bizrent (Connect Project), pa ponovo pokrenite deploy."
            : loadError.text}
        </p>
        <button className={`${secondaryButton} mt-4`} onClick={() => void reload()}>
          Pokušaj ponovo
        </button>
      </div>
    );
  }

  const openLead = open?.kind === "lead" ? (leads.find((l) => l.id === open.id) ?? null) : null;
  const openClient = open?.kind === "client" ? (clients.find((c) => c.id === open.id) ?? null) : null;
  const openRental = open?.kind === "rental" ? (rentals.find((r) => r.id === open.id) ?? null) : null;
  const sync_ = overview?.sync;
  const searchBox = (placeholder: string) => (
    <input className={`${controlClass} w-full max-w-xs`} placeholder={placeholder} value={search} onChange={(e) => setSearch(e.target.value)} />
  );

  const goTo = (id: Tab) => {
    setTab(id);
    setSearch("");
    setMoreOpen(false);
  };
  const count = (id: Tab): number | null =>
    id === "leads"
      ? newCount || null
      : id === "inbox"
        ? conversations.length || null
        : id === "offers"
          ? offers.length || null
          : id === "deadlines"
            ? dueSoon.length || null
            : null;
  const syncBox = sync_?.configured ? (
    <>
      <div className="mb-2">
        {sync_.lastRunAt ? `lemlist: ${fmtDateTime(sync_.lastRunAt)}${sync_.lastOk === false ? " (greška)" : ""}` : "lemlist još nije sinhronizovan"}
      </div>
      <button className={`${secondaryButton} w-full`} disabled={syncing} onClick={sync}>
        {syncing ? "Sinhronizujem…" : "Sinhronizuj"}
      </button>
    </>
  ) : (
    <span>lemlist nije povezan</span>
  );

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-white lg:flex">
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Prodaja">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => goTo(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-tile px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                tab === t.id ? "bg-navy text-white" : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              <NavIcon path={t.icon} />
              <span className="flex-1">{t.label}</span>
              {count(t.id) != null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                    t.id === "deadlines" ? "bg-danger text-white" : tab === t.id ? "bg-white/15 text-white" : "bg-chip text-ink"
                  }`}
                >
                  {count(t.id)}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="border-t border-line p-3 text-xs text-ink-muted">{syncBox}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto p-3 pb-24 sm:p-5 lg:pb-5">
        <div className="mx-auto max-w-[100rem]">
          {syncNote && (
            <div className={`mb-4 rounded-tile p-3 text-sm ${syncNote.ok ? "bg-mint text-green-ink" : "bg-danger-soft text-danger"}`}>
              {syncNote.text}
            </div>
          )}

          {tab === "overview" && overview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  { label: "Leadovi", value: String(overview.leadsTotal) },
                  { label: "Klijenti", value: String(overview.clientsTotal) },
                  { label: "Aktivni najmovi", value: String(overview.rentalsActive) },
                  { label: "Mesečni prihod od aktivnih", value: eur(overview.monthlyActiveEur) },
                ].map((card) => (
                  <div key={card.label} className="rounded-box border border-line bg-white p-4">
                    <div className="text-xs font-semibold text-ink-muted">{card.label}</div>
                    <div className="mt-1 text-2xl font-bold">{card.value}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-box border border-line bg-white p-4">
                <h3 className="mb-3 text-sm font-bold">Leadovi po statusu</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {LEAD_STAGES.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        setStageFilter(s.id);
                        setCampaignFilter("");
                        setSearch("");
                        setTab("leads");
                      }}
                      className="rounded-tile border border-line p-3 text-left hover:bg-surface"
                    >
                      <Badge tone={s.tone}>{s.label}</Badge>
                      <div className="mt-2 text-xl font-bold">{overview.stageCounts[s.id]}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-box border border-line bg-white p-4">
                <h3 className="mb-3 text-sm font-bold">Leadovi po izvoru</h3>
                {overview.sources.length === 0 ? (
                  <p className="text-sm text-ink-muted">Još nema leadova.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-sm">
                      <thead>
                        <tr>
                          <th className={th}>Izvor</th>
                          <th className={th}>Smer</th>
                          <th className={`${th} text-right`}>Leadova</th>
                          <th className={`${th} text-right`}>Odgovorilo</th>
                          <th className={`${th} text-right`}>Dobijeno</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.sources.map((row) => {
                          const direction = LEAD_DIRECTIONS.find((d) => d.id === row.direction);
                          const share = (n: number) => (row.leads ? ` (${Math.round((n / row.leads) * 100)}%)` : "");
                          return (
                            <tr
                              key={`${row.channel}-${row.direction}`}
                              className={rowClass}
                              onClick={() => {
                                setChannelFilter(row.channel ?? "none");
                                setDirectionFilter(row.direction ?? "");
                                setStageFilter("");
                                setCampaignFilter("");
                                setSearch("");
                                setTab("leads");
                              }}
                            >
                              <td className={td}>{channelLabel(row.channel)}</td>
                              <td className={td}>{direction ? <Badge tone={direction.tone}>{direction.label}</Badge> : ""}</td>
                              <td className={`${td} text-right font-semibold`}>{row.leads}</td>
                              <td className={`${td} text-right`}>
                                {row.replied}
                                <span className="text-ink-muted">{share(row.replied)}</span>
                              </td>
                              <td className={`${td} text-right`}>
                                {row.won}
                                <span className="text-ink-muted">{share(row.won)}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-box border border-line bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold">Rokovi koji kasne ili stižu uskoro</h3>
                    <button className="text-xs font-semibold text-ink-muted hover:underline" onClick={() => setTab("deadlines")}>
                      Svi rokovi
                    </button>
                  </div>
                  {dueSoon.length === 0 ? (
                    <p className="text-sm text-ink-muted">Nema rokova u narednih 60 dana.</p>
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {dueSoon.slice(0, 12).map((d) => (
                        <li key={`${d.rental.id}-${d.kind}`}>
                          <button className="w-full text-left hover:underline" onClick={() => setOpen({ kind: "rental", id: d.rental.id })}>
                            <Badge tone={LEVEL_TONE[d.level]}>{deadlineText(d)}</Badge> <b>{d.action}</b> · {d.rental.vehicle}
                            {d.rental.plate && ` (${d.rental.plate})`} · {d.rental.clientName}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-box border border-line bg-white p-4">
                  <h3 className="mb-3 text-sm font-bold">Poslednje aktivnosti iz lemlist-a</h3>
                  {overview.recentActivities.length === 0 ? (
                    <p className="text-sm text-ink-muted">
                      {sync_?.configured ? "Još nema aktivnosti. Pokrenite sinhronizaciju." : "lemlist nije povezan."}
                    </p>
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {overview.recentActivities.map((a) => (
                        <li key={a.id}>
                          <button className="w-full text-left hover:underline" onClick={() => setOpen({ kind: "lead", id: a.leadId })}>
                            <span className="text-ink-muted">{fmtDateTime(a.createdAt)}</span> · <b>{a.leadName}</b> · {activityLabel(a.type)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              {sync_?.lastMessage && (
                <p className="text-xs text-ink-muted">
                  Poslednja sinhronizacija: {sync_.lastMessage}
                  {sync_.webhookActive && " Promene iz lemlist-a stižu i odmah, bez čekanja."}
                </p>
              )}
            </div>
          )}

          {tab === "leads" && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="flex rounded-full border border-line bg-white p-1 text-sm font-semibold" role="tablist" aria-label="Prikaz leadova">
                  {(
                    [
                      { id: "novi", label: "Novi", n: newCount },
                      { id: "odgovorili", label: "Odgovorili", n: repliedCount },
                      { id: "svi", label: "Svi", n: leads.length },
                    ] as const
                  ).map((x) => (
                    <button
                      key={x.id}
                      role="tab"
                      aria-selected={segment === x.id}
                      onClick={() => setSegment(x.id)}
                      className={`rounded-full px-3.5 py-1.5 transition-colors ${segment === x.id ? "bg-navy text-white" : "text-ink-muted hover:text-ink"}`}
                    >
                      {x.label} <span className="tabular-nums opacity-70">{x.n}</span>
                    </button>
                  ))}
                </div>
                {searchBox("Pretraga: ime, firma, email")}
                <button className={secondaryButton} aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
                  Filteri{activeFilters > 0 && ` (${activeFilters})`}
                </button>
                <button className={`${primaryButton} ml-auto`} onClick={() => setOpen({ kind: "lead", id: null })}>
                  Novi lead
                </button>
              </div>
              <div className={`mb-3 flex-wrap items-center gap-2 ${showFilters ? "flex" : "hidden"}`}>
                <select className={controlClass} value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} aria-label="Vrsta lica">
                  <option value="">Fizička i pravna lica</option>
                  {PERSON_KINDS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <select className={controlClass} value={ddFilter} onChange={(e) => setDdFilter(e.target.value)} aria-label="Due diligence">
                  <option value="">Due diligence: svi</option>
                  {DD_STATUSES.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <select className={controlClass} value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} aria-label="Status">
                  <option value="">Svi statusi</option>
                  {LEAD_STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <select className={controlClass} value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)} aria-label="Izvor">
                  <option value="">Svi izvori</option>
                  {LEAD_CHANNELS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value="none">Nepoznat izvor</option>
                </select>
                <select
                  className={controlClass}
                  value={directionFilter}
                  onChange={(e) => setDirectionFilter(e.target.value)}
                  aria-label="Smer"
                >
                  <option value="">Dolazni i odlazni</option>
                  {LEAD_DIRECTIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
                {campaignNames.length > 0 && (
                  <select
                    className={`${controlClass} max-w-56`}
                    value={campaignFilter}
                    onChange={(e) => setCampaignFilter(e.target.value)}
                    aria-label="Kampanja"
                  >
                    <option value="">Sve kampanje</option>
                    {campaignNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                )}
                {activeFilters > 0 && (
                  <button
                    className="text-sm font-semibold text-link hover:underline"
                    onClick={() => {
                      setStageFilter("");
                      setCampaignFilter("");
                      setChannelFilter("");
                      setDirectionFilter("");
                      setKindFilter("");
                      setDdFilter("");
                    }}
                  >
                    Poništi filtere
                  </button>
                )}
              </div>
              {shownLeads.length === 0 ? (
                <Empty>
                  {leads.length === 0
                    ? "Još nema leadova. Pokrenite sinhronizaciju sa lemlist-om ili dodajte lead ručno."
                    : segment === "novi" && !search && activeFilters === 0
                      ? "Nema novih leadova. Svi su već obrađeni."
                      : "Nijedan lead ne odgovara filterima."}
                </Empty>
              ) : (
                <>
                <ul className="space-y-2 md:hidden">
                  {orderedLeads.slice(0, 200).map((l) => {
                    const stage = LEAD_STAGES.find((x) => x.id === l.stage);
                    return (
                      <li key={l.id}>
                        <button className="w-full rounded-box border border-card-line bg-white p-3.5 text-left active:bg-surface" onClick={() => setOpen({ kind: "lead", id: l.id })}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate font-semibold">{leadName(l)}</div>
                              <div className="truncate text-sm text-ink-muted">{l.companyName || l.email}</div>
                            </div>
                            <span className="shrink-0 text-xs text-ink-muted">{ago(l.lastReplyAt ?? l.lastActivityAt ?? l.createdAt)}</span>
                          </div>
                          {l.lastReplyText && <div className="mt-2 line-clamp-2 rounded-tile bg-warn-soft px-2.5 py-1.5 text-sm">{l.lastReplyText.slice(0, 200)}</div>}
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Badge tone={stage?.tone}>{stage?.label ?? l.stage}</Badge>
                            <KindBadge kind={l.personKind} />
                            <DdBadge status={l.ddStatus} />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className={`${tableWrap} hidden md:block`}>
                  <table className="w-full min-w-[900px]">
                    <thead>
                      <tr>
                        <th className={th}>Lead</th>
                        <th className={th}>Firma</th>
                        <th className={th}>Status</th>
                        <th className={th}>Due diligence</th>
                        <th className={th}>Izvor</th>
                        <th className={th}>Poslednja aktivnost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orderedLeads.slice(0, 500).map((l) => {
                        const stage = LEAD_STAGES.find((s) => s.id === l.stage);
                        const direction = LEAD_DIRECTIONS.find((d) => d.id === l.direction);
                        return (
                          <tr key={l.id} className={rowClass} onClick={() => setOpen({ kind: "lead", id: l.id })}>
                            <td className={td}>
                              <div className="font-semibold">{leadName(l)}</div>
                              <div className="text-xs text-ink-muted">{l.email}</div>
                              {l.lastReplyText && (
                                <div className="mt-1 line-clamp-2 max-w-md rounded bg-warn-soft px-2 py-1 text-xs text-ink">
                                  {l.lastReplyText.slice(0, 220)}
                                </div>
                              )}
                            </td>
                            <td className={td}>
                              <div className="mb-0.5">
                                <KindBadge kind={l.personKind} />
                              </div>
                              {l.companyName}
                              {l.jobTitle && <div className="text-xs text-ink-muted">{l.jobTitle}</div>}
                            </td>
                            <td className={td}>
                              <Badge tone={stage?.tone}>{stage?.label ?? l.stage}</Badge>
                              {l.syncError && <div className="mt-1 text-xs text-warn">nije poslato u lemlist</div>}
                            </td>
                            <td className={td}>
                              <DdBadge status={l.ddStatus} />
                              {l.ddCheckedAt && <div className="mt-1 text-xs text-ink-muted">{fmtDate(l.ddCheckedAt)}</div>}
                            </td>
                            <td className={td}>
                              <span className={l.channel ? "" : "text-ink-muted"}>{channelLabel(l.channel)}</span>
                              {direction && (
                                <span className="ml-2">
                                  <Badge tone={direction.tone}>{direction.label}</Badge>
                                </span>
                              )}
                              {l.lemlistCampaignName && <div className="text-xs text-ink-muted">{l.lemlistCampaignName}</div>}
                            </td>
                            <td className={td}>
                              {l.lastActivityType ? (
                                <>
                                  {activityLabel(l.lastActivityType)}
                                  <div className="text-xs text-ink-muted">{fmtDateTime(l.lastActivityAt)}</div>
                                </>
                              ) : (
                                <span className="text-ink-muted">{activityLabel(l.lemlistState)}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {shownLeads.length > 500 && (
                    <div className="border-t border-line/70 p-3 text-center text-xs text-ink-muted">
                      Prikazano prvih 500 od {shownLeads.length}. Suzite pretragu.
                    </div>
                  )}
                </div>
                </>
              )}
            </>
          )}

          {tab === "inbox" && (
            <div className="grid gap-4 lg:grid-cols-[minmax(18rem,24rem)_1fr]">
              <div>
                <div className="mb-3">{searchBox("Pretraga razgovora")}</div>
                {shownConversations.length === 0 ? (
                  <Empty>{conversations.length === 0 ? "Još niko nije odgovorio. Odgovori leadova se pojavljuju ovde." : "Nijedan razgovor ne odgovara pretrazi."}</Empty>
                ) : (
                  <ul className="overflow-hidden rounded-card border border-card-line bg-white lg:max-h-[calc(100dvh-13rem)] lg:overflow-y-auto">
                    {shownConversations.slice(0, 300).map((l) => {
                      const selected = inboxLead?.id === l.id;
                      const waiting = !l.lastActivityAt || (l.lastReplyAt ?? "") >= l.lastActivityAt;
                      return (
                        <li key={l.id} className="border-t border-line/70 first:border-t-0">
                          <button
                            className={`block w-full px-4 py-3 text-left transition-colors ${selected ? "lg:bg-mint" : "hover:bg-surface"}`}
                            onClick={() => {
                              setInboxLeadId(l.id);
                              // On a phone the conversation opens over the list; on a wide screen it sits beside it.
                              if (!window.matchMedia("(min-width: 1024px)").matches) setOpen({ kind: "lead", id: l.id });
                            }}
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-semibold">
                                {waiting && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-green align-middle" title="Čeka vaš odgovor" />}
                                {leadName(l)}
                              </span>
                              <span className="shrink-0 text-xs text-ink-muted">{ago(l.lastReplyAt)}</span>
                            </div>
                            {l.companyName && <div className="truncate text-xs text-ink-muted">{l.companyName}</div>}
                            <div className="mt-1 line-clamp-2 text-sm text-ink-muted">{l.lastReplyText?.slice(0, 180)}</div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div className="hidden min-w-0 lg:block">
                {inboxLead ? (
                  <div className="rounded-card border border-card-line bg-white p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold">{leadName(inboxLead)}</h2>
                        <div className="truncate text-sm text-ink-muted">{[inboxLead.companyName, inboxLead.email, inboxLead.phone].filter(Boolean).join(" · ")}</div>
                      </div>
                      <button className={secondaryButton} onClick={() => setOpen({ kind: "lead", id: inboxLead.id })}>
                        Otvori lead
                      </button>
                    </div>
                    <LeadConversation key={inboxLead.id} lead={inboxLead} onChanged={() => void reload()} />
                  </div>
                ) : (
                  <Empty>Izaberite razgovor sa leve strane.</Empty>
                )}
              </div>
            </div>
          )}

          {tab === "clients" && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {searchBox("Pretraga: naziv, PIB, kontakt")}
                <button className={`${primaryButton} ml-auto`} onClick={() => setOpen({ kind: "client", id: null })}>
                  Novi klijent
                </button>
              </div>
              {shownClients.length === 0 ? (
                <Empty>
                  {clients.length === 0
                    ? "Još nema klijenata. Dodajte klijenta ili pretvorite lead u klijenta."
                    : "Nijedan klijent ne odgovara pretrazi."}
                </Empty>
              ) : (
                <div className={tableWrap}>
                  <table className="w-full min-w-[720px]">
                    <thead>
                      <tr>
                        <th className={th}>Klijent</th>
                        <th className={th}>Kontakt</th>
                        <th className={th}>PIB</th>
                        <th className={th}>Najmovi</th>
                        <th className={`${th} text-right`}>Mesečno</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shownClients.map((c) => (
                        <tr key={c.id} className={rowClass} onClick={() => setOpen({ kind: "client", id: c.id })}>
                          <td className={td}>
                            <div className="font-semibold">{c.name}</div>
                            <div className="text-xs text-ink-muted">{CLIENT_KINDS.find((k) => k.id === c.kind)?.label}</div>
                          </td>
                          <td className={td}>
                            {c.contactPerson}
                            <div className="text-xs text-ink-muted">{[c.email, c.phone].filter(Boolean).join(" · ")}</div>
                          </td>
                          <td className={td}>{c.pib}</td>
                          <td className={td}>
                            {c.activeRentals} aktivnih
                            <div className="text-xs text-ink-muted">{c.totalRentals} ukupno</div>
                          </td>
                          <td className={`${td} text-right`}>{c.monthlyEur ? eur(c.monthlyEur) : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === "stats" && <StatsTab />}

          {tab === "offers" && (
            <OffersTab
              offers={offers}
              onChanged={() => void reload()}
              onOpenLead={(id) => setOpen({ kind: "lead", id })}
              onOpenRental={(id) => {
                setTab("rentals");
                setOpen({ kind: "rental", id });
              }}
            />
          )}

          {tab === "rentals" && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {searchBox("Pretraga: vozilo, klijent, tablice")}
                <select
                  className={controlClass}
                  value={rentalStatusFilter}
                  onChange={(e) => setRentalStatusFilter(e.target.value)}
                  aria-label="Status najma"
                >
                  <option value="">Svi statusi</option>
                  {RENTAL_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <button
                  className={`${primaryButton} ml-auto`}
                  disabled={clients.length === 0}
                  title={clients.length === 0 ? "Prvo dodajte klijenta" : undefined}
                  onClick={() => setOpen({ kind: "rental", id: null })}
                >
                  Novi najam
                </button>
              </div>
              {shownRentals.length === 0 ? (
                <Empty>
                  {rentals.length === 0
                    ? clients.length === 0
                      ? "Još nema najmova. Najam se dodaje klijentu, pa prvo dodajte klijenta."
                      : "Još nema najmova."
                    : "Nijedan najam ne odgovara filterima."}
                </Empty>
              ) : (
                <div className={tableWrap}>
                  <table className="w-full min-w-[820px]">
                    <thead>
                      <tr>
                        <th className={th}>Vozilo</th>
                        <th className={th}>Klijent</th>
                        <th className={th}>Vrsta</th>
                        <th className={th}>Period</th>
                        <th className={`${th} text-right`}>Rata</th>
                        <th className={th}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shownRentals.map((r) => {
                        const status = RENTAL_STATUSES.find((s) => s.id === r.status);
                        return (
                          <tr key={r.id} className={rowClass} onClick={() => setOpen({ kind: "rental", id: r.id })}>
                            <td className={td}>
                              <div className="font-semibold">{r.vehicle}</div>
                              <div className="text-xs text-ink-muted">{r.plate}</div>
                            </td>
                            <td className={td}>{r.clientName}</td>
                            <td className={td}>{RENTAL_TYPES.find((t) => t.id === r.rentalType)?.label}</td>
                            <td className={td}>
                              {r.startDate ? `${fmtDate(r.startDate)} do ${fmtDate(r.endDate) || "?"}` : ""}
                              {r.termMonths != null && <div className="text-xs text-ink-muted">{r.termMonths} meseci</div>}
                            </td>
                            <td className={`${td} text-right`}>{eur(r.monthlyRateEur)}</td>
                            <td className={td}>
                              <Badge tone={status?.tone}>{status?.label}</Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === "deadlines" && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {searchBox("Pretraga: vozilo, klijent, tablice")}
                <span className="ml-auto text-xs text-ink-muted">
                  <span className="font-semibold text-danger">crveno</span> kasni ·{" "}
                  <span className="font-semibold text-warn">narandžasto</span> u narednih 60 dana ili 2.000 km
                </span>
              </div>
              {shownTracked.length === 0 ? (
                <Empty>
                  {tracked.length === 0
                    ? "Nema aktivnih najmova. Rokovi se prate za najmove u statusu „Aktivan“ ili „U pripremi“."
                    : "Nijedan najam ne odgovara pretrazi."}
                </Empty>
              ) : (
                <div className={tableWrap}>
                  <table className="w-full min-w-[980px]">
                    <thead>
                      <tr>
                        <th className={th}>Vozilo</th>
                        <th className={th}>Kilometraža</th>
                        {DEADLINE_COLUMNS.map((c) => (
                          <th key={c.kind} className={th}>
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shownTracked.map(({ rental: r, deadlines }) => (
                        <tr key={r.id} className={rowClass} onClick={() => setOpen({ kind: "rental", id: r.id })}>
                          <td className={td}>
                            <div className="font-semibold">{r.vehicle}</div>
                            <div className="text-xs text-ink-muted">{[r.plate, r.clientName].filter(Boolean).join(" · ")}</div>
                          </td>
                          <td className={td}>
                            {r.currentKm != null ? (
                              <>
                                {r.currentKm.toLocaleString("sr-RS")} km
                                {r.kmUpdatedOn && <div className="text-xs text-ink-muted">očitano {fmtDate(r.kmUpdatedOn)}</div>}
                              </>
                            ) : (
                              <span className="text-ink-muted">nije uneto</span>
                            )}
                          </td>
                          {DEADLINE_COLUMNS.map((c) => (
                            <DeadlineCell
                              key={c.kind}
                              deadline={deadlines.find((d) => d.kind === c.kind)}
                              detail={
                                c.kind === "servis"
                                  ? r.servicePlace
                                  : c.kind === "gume"
                                    ? [
                                        TIRE_SETS.find((t) => t.id === r.tiresOn && t.id)?.label.toLowerCase().concat(" na vozilu"),
                                        r.tireHotel && `hotel: ${r.tireHotel}${r.tireStored ? ` (${r.tireStored})` : ""}`,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")
                                    : undefined
                              }
                            />
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Prodaja">
        {TABS.filter((t) => t.primary).map((t) => (
          <button
            key={t.id}
            onClick={() => goTo(t.id)}
            aria-current={tab === t.id ? "page" : undefined}
            className={`relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[0.7rem] font-semibold ${tab === t.id ? "text-navy" : "text-ink-muted"}`}
          >
            <NavIcon path={t.icon} />
            {t.label}
            {count(t.id) != null && (
              <span className={`absolute right-[calc(50%-1.6rem)] top-1 rounded-full px-1.5 text-[0.65rem] tabular-nums text-white ${t.id === "deadlines" ? "bg-danger" : "bg-navy"}`}>
                {count(t.id)! > 99 ? "99+" : count(t.id)}
              </span>
            )}
          </button>
        ))}
        <button
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[0.7rem] font-semibold ${TABS.some((t) => !t.primary && t.id === tab) ? "text-navy" : "text-ink-muted"}`}
        >
          <NavIcon path="M5 12h.01M12 12h.01M19 12h.01" />
          Više
        </button>
      </nav>
      {moreOpen && (
        <div className="fixed inset-0 z-10 bg-panel/40 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-card bg-white p-4 pb-[calc(env(safe-area-inset-bottom)+5rem)]" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-2 gap-2">
              {TABS.filter((t) => !t.primary).map((t) => (
                <button
                  key={t.id}
                  onClick={() => goTo(t.id)}
                  className={`flex items-center gap-3 rounded-tile border px-3 py-3 text-sm font-semibold ${tab === t.id ? "border-navy bg-navy text-white" : "border-line text-ink"}`}
                >
                  <NavIcon path={t.icon} />
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mt-4 text-xs text-ink-muted">{syncBox}</div>
          </div>
        </div>
      )}

      {open?.kind === "lead" && (open.id === null || openLead) && (
        <LeadDrawer
          key={open.id ?? "new"}
          lead={openLead}
          campaigns={overview?.campaigns ?? []}
          lemlistReady={Boolean(sync_?.configured)}
          composeOfferId={open.offerId}
          onClose={() => setOpen(null)}
          onChanged={() => void reload()}
          onOpenClient={(id) => {
            setTab("clients");
            setOpen({ kind: "client", id });
          }}
        />
      )}
      {open?.kind === "client" && (open.id === null || openClient) && (
        <ClientDrawer
          key={open.id ?? "new"}
          client={openClient}
          rentals={rentals.filter((r) => r.clientId === open.id)}
          onClose={() => setOpen(null)}
          onChanged={() => void reload()}
          onOpenRental={(r) => setOpen({ kind: "rental", id: r.id })}
          onNewRental={(clientId) => setOpen({ kind: "rental", id: null, clientId })}
          onOpenLead={(id) => setOpen({ kind: "lead", id })}
        />
      )}
      {open?.kind === "rental" && (open.id === null || openRental) && (
        <RentalDrawer
          key={open.id ?? "new"}
          rental={openRental}
          clients={clients}
          presetClientId={open.clientId}
          onClose={() => setOpen(null)}
          onChanged={() => void reload()}
        />
      )}
    </div>
  );
}
