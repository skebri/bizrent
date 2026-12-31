"use client";

import { useState } from "react";
import { LEAD_DIRECTIONS, LOST_REASONS, OFFER_STATUSES, PERSON_KINDS, channelLabel, type LeadOffer } from "@/lib/sales/types";
import { Badge, DdBadge, Empty, KindBadge, ErrorNote, api, controlClass, eur, fmtDate, fmtDateTime, primaryButton, secondaryButton, tableWrap, td, th } from "./ui";

/** "Opened" is not a status someone sets: it shows on a sent offer once the client has visited the link. */
function statusBadge(o: LeadOffer) {
  if (o.status === "poslata" && o.viewCount > 0) return <Badge tone="amber">Otvorena {o.viewCount}×</Badge>;
  const status = OFFER_STATUSES.find((s) => s.id === o.status);
  return <Badge tone={status?.tone}>{status?.label ?? o.status}</Badge>;
}

const FILTERS = [
  { id: "", label: "Sve ponude" },
  { id: "nacrt", label: "Nacrti" },
  { id: "poslata", label: "Poslate, čeka se odgovor" },
  { id: "otvorena", label: "Otvorene, bez odluke" },
  { id: "prihvacena", label: "Prihvaćene" },
  { id: "odbijena", label: "Odbijene" },
];

export default function OffersTab({
  offers: all,
  onChanged,
  onOpenLead,
  onOpenRental,
}: {
  offers: LeadOffer[];
  onChanged: () => void;
  onOpenLead: (leadId: string) => void;
  onOpenRental: (rentalId: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState<string>(LOST_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ offer: LeadOffer }>("/api/sales/offers", "POST", {});
      window.location.assign(`/sales/offers/${r.offer.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ponuda nije napravljena.");
      setBusy(false);
    }
  }

  async function decide(offer: LeadOffer, status: string, lostReason?: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ rentalId: string | null }>(`/api/sales/offers/${offer.id}`, "PATCH", { status, lostReason });
      setRejecting(null);
      onChanged();
      if (result.rentalId) onOpenRental(result.rentalId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Izmena nije sačuvana.");
    } finally {
      setBusy(false);
    }
  }

  const offers = kind ? all.filter((o) => o.personKind === kind) : all;
  const count = (test: (o: LeadOffer) => boolean) => offers.filter(test).length;
  const sum = (test: (o: LeadOffer) => boolean) => offers.filter(test).reduce((total, o) => total + (o.monthlyRateEur ?? 0), 0);
  const sent = count((o) => Boolean(o.sentAt));
  const accepted = count((o) => o.status === "prihvacena");
  const cards = [
    { label: "Napravljene", value: String(offers.length) },
    { label: "Poslate", value: String(sent) },
    { label: "Otvorio klijent", value: String(count((o) => o.viewCount > 0)) },
    { label: "Prihvaćene", value: sent ? `${accepted} (${Math.round((accepted / sent) * 100)}%)` : String(accepted) },
    { label: "Mesečno iz prihvaćenih", value: eur(sum((o) => o.status === "prihvacena")) },
  ];
  const q = search.trim().toLowerCase();
  const shown = offers.filter(
    (o) =>
      (!filter ||
        (filter === "otvorena" ? o.status === "poslata" && o.viewCount > 0 : filter === "poslata" ? o.status === "poslata" && o.viewCount === 0 : o.status === filter)) &&
      (!q || [o.title, o.leadName, o.companyName, o.offerNumber].some((v) => v.toLowerCase().includes(q))),
  );

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-500">{card.label}</div>
            <div className="mt-1 text-xl font-bold">{card.value}</div>
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          className={`${controlClass} w-full max-w-xs`}
          placeholder="Pretraga: vozilo, klijent, broj ponude"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className={controlClass} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Vrsta lica">
          <option value="">Fizička i pravna lica</option>
          {PERSON_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
        <select className={controlClass} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Status ponude">
          {FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <button className={`${primaryButton} ml-auto`} disabled={busy} title="Ponuda koju pišete sami ili gotov fajl. Za ponudu vezanu za leada krenite iz leada." onClick={create}>
          + Nova ponuda
        </button>
      </div>
      <ErrorNote text={error} />
      {shown.length === 0 ? (
        <Empty>
          {all.length === 0
            ? "Još nema ponuda. Otvorite leada i kliknite „Napravi ponudu“, ili napišite ponudu sami dugmetom „Nova ponuda“."
            : "Nijedna ponuda ne odgovara filterima."}
        </Empty>
      ) : (
        <div className={tableWrap}>
          <table className="w-full min-w-[900px]">
            <thead>
              <tr>
                <th className={th}>Ponuda</th>
                <th className={th}>Lead</th>
                <th className={th}>Izvor</th>
                <th className={`${th} text-right`}>Rata</th>
                <th className={th}>Status</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => {
                const direction = LEAD_DIRECTIONS.find((d) => d.id === o.direction);
                return (
                  <tr key={o.id} className="border-t border-slate-100">
                    <td className={td}>
                      <a className="font-semibold hover:underline" href={`/o/${o.token}`} target="_blank" rel="noopener noreferrer">
                        {o.title}
                      </a>
                      <div className="text-xs text-slate-500">
                        {o.offerNumber} · {fmtDate(o.createdAt)}
                        {o.createdBy && ` · ${o.createdBy}`}
                        {o.origin === "rucno" && " · ručno"}
                        {o.fileName && ` · 📎 ${o.fileOnly ? "samo fajl" : "sa fajlom"}`}
                      </div>
                    </td>
                    <td className={td}>
                      {o.leadId ? (
                        <button className="text-left font-semibold hover:underline" onClick={() => onOpenLead(o.leadId!)}>
                          {o.leadName || "Lead"}
                        </button>
                      ) : (
                        <span className="text-slate-400">bez leada</span>
                      )}
                      {o.companyName && o.companyName !== o.leadName && <div className="text-xs text-slate-500">{o.companyName}</div>}
                      {o.leadId && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          <KindBadge kind={o.personKind} />
                          <DdBadge status={o.ddStatus} />
                        </div>
                      )}
                    </td>
                    <td className={td}>
                      {channelLabel(o.channel)}
                      {direction && <div className="text-xs text-slate-500">{direction.label}</div>}
                    </td>
                    <td className={`${td} text-right`}>
                      {eur(o.monthlyRateEur)}
                      <div className="text-xs text-slate-500">{o.rateSuffix}</div>
                    </td>
                    <td className={td}>
                      {statusBadge(o)}
                      <div className="mt-1 text-xs text-slate-500">
                        {o.status === "odbijena" && o.lostReason
                          ? o.lostReason
                          : o.status === "prihvacena"
                            ? fmtDate(o.decidedAt)
                            : o.viewCount > 0
                              ? `poslednji put ${fmtDateTime(o.lastViewedAt)}`
                              : o.sentAt
                                ? `poslata ${fmtDate(o.sentAt)}`
                                : "nije poslata"}
                      </div>
                    </td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      {rejecting === o.id ? (
                        <span className="flex items-center justify-end gap-2">
                          <select className={controlClass} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Razlog">
                            {LOST_REASONS.map((r) => (
                              <option key={r}>{r}</option>
                            ))}
                          </select>
                          <button className={primaryButton} disabled={busy} onClick={() => decide(o, "odbijena", reason)}>
                            Potvrdi
                          </button>
                          <button className={secondaryButton} onClick={() => setRejecting(null)}>
                            Odustani
                          </button>
                        </span>
                      ) : o.status === "prihvacena" || o.status === "odbijena" ? (
                        <button
                          className="text-xs font-semibold text-slate-500 hover:underline"
                          disabled={busy}
                          onClick={() => decide(o, o.sentAt ? "poslata" : "nacrt")}
                        >
                          Vrati na čekanje
                        </button>
                      ) : (
                        <span className="flex items-center justify-end gap-3 text-xs font-semibold">
                          <a className="text-slate-700 hover:underline" href={`/sales/offers/${o.id}`}>
                            Izmeni
                          </a>
                          {!o.sentAt && o.leadId && (
                            <a className="text-blue-700 hover:underline" href={`/sales?lead=${o.leadId}&offer=${o.id}`}>
                              Pošalji
                            </a>
                          )}
                          <button
                            className="text-green-700 hover:underline"
                            disabled={busy}
                            title="Označava leada kao dobijenog i pravi klijenta i najam u pripremi"
                            onClick={() => decide(o, "prihvacena")}
                          >
                            Prihvaćena
                          </button>
                          <button className="text-red-700 hover:underline" disabled={busy} onClick={() => setRejecting(o.id)}>
                            Odbijena
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
