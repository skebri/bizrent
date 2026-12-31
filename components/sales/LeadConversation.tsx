"use client";

import { useCallback, useEffect, useState } from "react";
import { leadName, type Lead, type LeadMessage, type LeadOffer, type SendRoutes } from "@/lib/sales/types";
import { DdBadge, ErrorNote, KindBadge, api, eur, fmtDateTime, inputClass, primaryButton, secondaryButton } from "./ui";

const rateText = (offer: LeadOffer) => (offer.monthlyRateEur != null ? `, mesečna rata ${eur(offer.monthlyRateEur)} ${offer.rateSuffix}`.trimEnd() : "");

function offerEmail(lead: Lead, offers: LeadOffer[]): string {
  const link = (offer: LeadOffer) => `${window.location.origin}/o/${offer.token}`;
  const body =
    offers.length === 1
      ? `hvala na javljanju. Pripremili smo ponudu za ${offers[0].title}${rateText(offers[0])}. Možete je pogledati i sačuvati na ovom linku:\n${link(offers[0])}`
      : `hvala na javljanju. Pripremili smo ${offers.length} ${offers.length < 5 ? "ponude" : "ponuda"} koje možete pogledati i sačuvati na ovim linkovima:\n\n` +
        offers.map((o, i) => `${i + 1}. ${o.title}${rateText(o)}\n${link(o)}`).join("\n\n");
  return [
    lead.firstName ? `Poštovani ${lead.firstName},` : "Poštovani,",
    body,
    offers.length === 1 ? "Stojimo na raspolaganju za sva pitanja i izmene ponude." : "Stojimo na raspolaganju za sva pitanja i izmene ponuda.",
    "Srdačan pozdrav,\nBizRent",
  ].join("\n\n");
}

interface Draft {
  /** Offers the email carries links to; empty for a plain reply. */
  offerIds: string[];
  channel: "email" | "linkedin";
  subject: string;
  text: string;
}

const offerDraft = (lead: Lead, offers: LeadOffer[]): Draft => ({
  offerIds: offers.map((o) => o.id),
  channel: "email",
  subject: offers.length === 1 ? `Ponuda BizRent: ${offers[0].title}` : `Ponude BizRent (${offers.length})`,
  text: offerEmail(lead, offers),
});

const ROUTE_NOTE = {
  lemlist: "Šalje se preko lemlist-a, kao odgovor u postojećoj prepisci.",
  microsoft: "Šalje se sa povezanog Microsoft naloga.",
  mailto: "Microsoft nalog još nije povezan, pa se mejl otvara u vašem mejl programu. Kad ga pošaljete, označite ga ovde kao poslat.",
};

/** What the lead wrote, the offers made for them, and the reply box. */
export default function LeadConversation({
  lead,
  composeOfferId,
  onChanged,
}: {
  lead: Lead;
  /** Offer to open the email for, right after it was saved in the assistant. */
  composeOfferId?: string;
  onChanged: () => void;
}) {
  const [messages, setMessages] = useState<LeadMessage[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [offers, setOffers] = useState<LeadOffer[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [routes, setRoutes] = useState<SendRoutes | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [marking, setMarking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    const [m, o] = await Promise.all([
      api<{ messages: LeadMessage[]; note: string | null; routes: SendRoutes | null }>(`/api/sales/leads/${lead.id}/messages`).catch(() => ({
        messages: [],
        note: "Prepiska trenutno nije dostupna.",
        routes: null,
      })),
      api<{ offers: LeadOffer[] }>(`/api/sales/leads/${lead.id}/offers`).catch(() => ({ offers: [] })),
    ]);
    setMessages(m.messages);
    setNote(m.note);
    setRoutes(m.routes);
    setOffers(o.offers);
    return o.offers;
  }, [lead.id]);

  useEffect(() => {
    let live = true;
    // State is set only after the requests resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load().then((list) => {
      // Several ids, comma-separated, when the assistant made more than one offer for this lead.
      const ids = composeOfferId ? composeOfferId.split(",") : [];
      const chosen = ids.map((id) => list.find((o) => o.id === id)).filter((o): o is LeadOffer => Boolean(o));
      if (live && chosen.length) setDraft(offerDraft(lead, chosen));
    });
    return () => {
      live = false;
    };
    // The draft is prepared once, when the panel opens for this lead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id, composeOfferId, load]);

  const emailRoute = routes?.email ?? null;
  const viaMailProgram = draft?.channel === "email" && emailRoute === "mailto";

  async function send() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/sales/leads/${lead.id}/send`, "POST", {
        message: draft.text,
        subject: draft.subject || undefined,
        channel: draft.channel,
        offerIds: draft.offerIds.length ? draft.offerIds : undefined,
        manual: viaMailProgram || undefined,
      });
      setDraft(null);
      setSent(true);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Poruka nije poslata.");
    } finally {
      setBusy(false);
    }
  }

  async function mark(action: "interested" | "notinterested" | "pause" | "resume") {
    setMarking(true);
    setError(null);
    try {
      await api(`/api/sales/leads/${lead.id}/lemlist`, "POST", { action });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Izmena nije sačuvana.");
    } finally {
      setMarking(false);
    }
  }

  const replies = (messages ?? []).filter((m) => m.fromLead);
  const lastReply = replies[replies.length - 1];
  const shown = showAll ? (messages ?? []) : lastReply ? [lastReply] : [];
  const canSend = Boolean(emailRoute);
  const mailtoHref =
    draft && lead.email
      ? `mailto:${encodeURIComponent(lead.email).replace("%40", "@")}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.text)}`
      : "#";

  return (
    <div className="mb-5 rounded-box border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold">
          {showAll ? "Prepiska" : "Poruka leada"}
          <KindBadge kind={lead.personKind} />
          <DdBadge status={lead.ddStatus} />
        </h3>
        {(messages?.length ?? 0) > shown.length || showAll ? (
          <button className="text-xs font-semibold text-link hover:underline" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Samo poslednja poruka" : `Cela prepiska (${messages?.length})`}
          </button>
        ) : null}
      </div>

      {messages === null ? (
        <p className="mt-2 text-sm text-ink-muted">Učitavam poruke…</p>
      ) : shown.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">
          {note ?? (messages.length > 0 ? "Lead još nije odgovorio." : "Sa ovim leadom još nema poruka.")}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {shown.map((m) => (
            <li
              key={m.id}
              className={`rounded-tile p-3 text-sm ${m.fromLead ? "bg-warn-soft" : "ml-6 bg-surface"}`}
            >
              <div className="mb-1 text-xs text-ink-muted">
                <b className="text-ink">{m.fromLead ? leadName(lead) : (m.sender ?? "BizRent")}</b> · {fmtDateTime(m.createdAt)}
                {m.channel === "linkedin" && " · LinkedIn"}
                {m.via === "microsoft" && " · Microsoft nalog"}
                {m.via === "rucno" && " · poslato iz mejl programa"}
                {m.subject && ` · ${m.subject}`}
              </div>
              <div className="whitespace-pre-wrap break-words">{m.text}</div>
            </li>
          ))}
        </ul>
      )}

      {offers.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ink-muted">
            Ponude za ovog leada
            {canSend && offers.filter((o) => !o.sentAt).length > 1 && (
              <button className="text-link hover:underline" onClick={() => setDraft(offerDraft(lead, offers.filter((o) => !o.sentAt).reverse()))}>
                Pošalji sve neposlate ({offers.filter((o) => !o.sentAt).length}) u jednom mejlu
              </button>
            )}
          </div>
          <ul className="space-y-1.5">
            {offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-tile border border-line px-3 py-2 text-sm">
                <span>
                  <b>{o.title}</b>
                  {o.monthlyRateEur != null && ` · ${eur(o.monthlyRateEur)} ${o.rateSuffix}`}
                  <span className="block text-xs text-ink-muted">
                    Ponuda {o.offerNumber} · {o.sentAt ? `poslata ${fmtDateTime(o.sentAt)}` : `napravljena ${fmtDateTime(o.createdAt)}, nije poslata`}
                  </span>
                </span>
                <span className="flex items-center gap-3 text-xs font-semibold">
                  <a className="text-link hover:underline" href={`/o/${o.token}`} target="_blank" rel="noopener noreferrer">
                    Otvori
                  </a>
                  <a className="text-link hover:underline" href={`/sales/offers/${o.id}`}>
                    Izmeni
                  </a>
                  {canSend && (
                    <button className="text-link hover:underline" onClick={() => setDraft(offerDraft(lead, [o]))}>
                      {o.sentAt ? "Pošalji ponovo" : "Pošalji"}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {draft ? (
        <div className="mt-4">
          <div className="mb-1 text-xs font-semibold text-ink-muted">
            {draft.channel === "linkedin"
              ? `LinkedIn poruka za ${leadName(lead)}. Šalje se preko lemlist-a.`
              : `Mejl za ${lead.email ?? leadName(lead)}${draft.offerIds.length > 1 ? ` sa linkovima ka ${draft.offerIds.length} ${draft.offerIds.length < 5 ? "ponude" : "ponuda"}` : draft.offerIds.length ? " sa linkom ka ponudi" : ""}. ${emailRoute ? ROUTE_NOTE[emailRoute] : ""}`}
          </div>
          {draft.channel === "email" && emailRoute !== "lemlist" && (
            <input
              className={`${inputClass} mb-2`}
              placeholder="Naslov mejla"
              value={draft.subject}
              onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
            />
          )}
          {draft.offerIds.length > 0 && lead.ddStatus !== "prosao" && (
            <div className="mb-2 rounded-tile bg-warn-soft px-3 py-2 text-xs text-warn">
              {lead.ddStatus === "nije_prosao"
                ? "Due diligence za ovog leada nije prošao. Proverite da li ponuda treba da ide."
                : "Due diligence za ovog leada još nije završen. Ponudu možete poslati, a proveru upisati na leadu."}
            </div>
          )}
          <textarea
            className={inputClass}
            rows={11}
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          />
          <ErrorNote text={error} />
          <div className="mt-2 flex gap-2">
            {viaMailProgram && (
              <a className={primaryButton} href={mailtoHref}>
                Otvori u mejl programu
              </a>
            )}
            <button
              className={viaMailProgram ? secondaryButton : primaryButton}
              disabled={busy || draft.text.trim().length < 2}
              onClick={send}
            >
              {busy ? "Čuvam…" : viaMailProgram ? "Označi kao poslato" : draft.channel === "linkedin" ? "Pošalji na LinkedIn" : "Pošalji mejl"}
            </button>
            <button className={secondaryButton} disabled={busy} onClick={() => setDraft(null)}>
              Odustani
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <a className={primaryButton} href={`/?lead=${lead.id}`} title="Asistent traži vozilo, računa ratu i sastavlja ponudu">
            Napravi ponudu
          </a>
          <button
            className={secondaryButton}
            title="Ponuda koju pišete sami ili gotov fajl (PDF, Word)"
            onClick={async () => {
              try {
                const r = await api<{ offer: LeadOffer }>("/api/sales/offers", "POST", { leadId: lead.id });
                window.location.assign(`/sales/offers/${r.offer.id}`);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Ponuda nije napravljena.");
              }
            }}
          >
            Napiši ručno ili priloži fajl
          </button>
          {canSend && (
            <button
              className={secondaryButton}
              onClick={() => {
                setSent(false);
                setDraft({ offerIds: [], channel: "email", subject: lastReply?.subject ?? "BizRent", text: "" });
              }}
            >
              Odgovori mejlom
            </button>
          )}
          {routes?.linkedin && (
            <button
              className={secondaryButton}
              onClick={() => {
                setSent(false);
                setDraft({ offerIds: [], channel: "linkedin", subject: "", text: "" });
              }}
            >
              LinkedIn poruka
            </button>
          )}
          {sent && <span className="text-sm font-semibold text-green-ink">Poruka je zabeležena kao poslata.</span>}
          <ErrorNote text={error} />
        </div>
      )}
      {routes?.lemlist && !draft && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-xs">
          <span className="font-semibold text-ink-muted">U lemlist-u:</span>
          <button className="font-semibold text-green-ink hover:underline disabled:opacity-50" disabled={marking} onClick={() => mark("interested")}>
            Zainteresovan
          </button>
          <button className="font-semibold text-danger hover:underline disabled:opacity-50" disabled={marking} onClick={() => mark("notinterested")}>
            Nije zainteresovan
          </button>
          <button
            className="font-semibold text-link hover:underline disabled:opacity-50"
            disabled={marking}
            title="Automatske poruke iz kampanje za ovog leada. Vaše poruke iz panela idu i dalje."
            onClick={() => mark(lead.lemlistPaused ? "resume" : "pause")}
          >
            {lead.lemlistPaused ? "Nastavi automatske poruke" : "Zaustavi automatske poruke"}
          </button>
          {lead.lemlistPaused && <span className="text-ink-muted">Automatske poruke su zaustavljene.</span>}
        </div>
      )}
      {routes && !routes.lemlist && !routes.microsoftReady && !draft && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-ink-muted">
          Ovaj lead nije u lemlist-u. Kad se poveže Microsoft nalog, mejlovi će se slati i stizati direktno ovde. Do tada se mejl otvara u vašem
          mejl programu.
        </p>
      )}
    </div>
  );
}
