"use client";

import { useEffect, useState } from "react";
import { LEAD_DIRECTIONS, PERSON_KINDS, channelLabel, type FunnelRow, type SalesStats } from "@/lib/sales/types";
import { Badge, Empty, ErrorNote, api, controlClass, eur, tableWrap, td, th } from "./ui";

const PERIODS = [
  { days: "", label: "Sve do sada" },
  { days: "30", label: "Poslednjih 30 dana" },
  { days: "90", label: "Poslednjih 90 dana" },
  { days: "365", label: "Poslednjih godinu dana" },
];
const ORIGIN_LABEL: Record<string, string> = { asistent: "Asistent", rucno: "Ručno napisana", fajl: "Gotov fajl" };

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "");
const days = (n: number | null) => (n == null ? "" : n < 1 ? "isti dan" : `${n.toFixed(1).replace(".", ",")} d`);

function Cell({ n, of }: { n: number; of: number }) {
  return (
    <td className={`${td} text-right tabular-nums`}>
      {n}
      {n > 0 && <span className="ml-1 text-xs text-slate-500">{pct(n, of)}</span>}
    </td>
  );
}

function Funnel({ title, hint, rows, first }: { title: string; hint: string; rows: FunnelRow[]; first: (row: FunnelRow) => React.ReactNode }) {
  const total = (pick: (r: FunnelRow) => number) => rows.reduce((sum, r) => sum + pick(r), 0);
  return (
    <section className="mb-6">
      <h3 className="text-sm font-bold">{title}</h3>
      <p className="mb-2 text-xs text-slate-500">{hint}</p>
      {rows.length === 0 ? (
        <Empty>Nema leadova u ovom periodu.</Empty>
      ) : (
        <div className={tableWrap}>
          <table className="w-full min-w-[860px]">
            <thead>
              <tr>
                <th className={th}>Izvor</th>
                <th className={`${th} text-right`}>Leadova</th>
                <th className={`${th} text-right`}>Odgovorilo</th>
                <th className={`${th} text-right`}>Dobilo ponudu</th>
                <th className={`${th} text-right`}>Ponuda poslata</th>
                <th className={`${th} text-right`}>Dobijeno</th>
                <th className={`${th} text-right`}>Mesečno iz prihvaćenih</th>
                <th className={`${th} text-right`}>Do prve ponude</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className={td}>{first(row)}</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{row.leads}</td>
                  <Cell n={row.replied} of={row.leads} />
                  <Cell n={row.offered} of={row.leads} />
                  <Cell n={row.sent} of={row.leads} />
                  <Cell n={row.won} of={row.leads} />
                  <td className={`${td} text-right tabular-nums`}>{row.wonMonthlyEur ? eur(row.wonMonthlyEur) : ""}</td>
                  <td className={`${td} text-right tabular-nums`}>{days(row.daysToOffer)}</td>
                </tr>
              ))}
              {rows.length > 1 && (
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <td className={td}>Ukupno</td>
                  <td className={`${td} text-right tabular-nums`}>{total((r) => r.leads)}</td>
                  <Cell n={total((r) => r.replied)} of={total((r) => r.leads)} />
                  <Cell n={total((r) => r.offered)} of={total((r) => r.leads)} />
                  <Cell n={total((r) => r.sent)} of={total((r) => r.leads)} />
                  <Cell n={total((r) => r.won)} of={total((r) => r.leads)} />
                  <td className={`${td} text-right tabular-nums`}>{eur(total((r) => r.wonMonthlyEur))}</td>
                  <td className={td}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Where leads come from and how far each source gets them: replies, offers, deals. */
export default function StatsTab() {
  const [period, setPeriod] = useState("");
  const [kind, setKind] = useState("");
  const [stats, setStats] = useState<SalesStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<SalesStats>(`/api/sales/stats?days=${period}&kind=${kind}`)
      .then((r) => {
        if (!live) return;
        setStats(r);
        setError(null);
      })
      .catch((err) => live && setError(err instanceof Error ? err.message : "Statistika nije učitana."));
    return () => {
      live = false;
    };
  }, [period, kind]);

  const o = stats?.offers;
  const cards = o
    ? [
        { label: "Napravljene ponude", value: String(o.made) },
        { label: "Poslate", value: `${o.sent}`, sub: pct(o.sent, o.made) && `${pct(o.sent, o.made)} napravljenih` },
        { label: "Otvorio klijent", value: String(o.opened), sub: pct(o.opened, o.made) && `${pct(o.opened, o.made)} napravljenih` },
        { label: "Prihvaćene", value: String(o.accepted), sub: pct(o.accepted, o.sent) && `${pct(o.accepted, o.sent)} poslatih` },
        { label: "Odbijene", value: String(o.rejected) },
        { label: "Mesečno iz prihvaćenih", value: eur(o.acceptedMonthlyEur) },
        { label: "Od slanja do odluke", value: days(o.daysToDecision) || "nema podataka" },
        { label: "Čeka odgovor duže od 7 dana", value: String(o.waitingOverWeek) },
      ]
    : [];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select className={controlClass} value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period">
          {PERIODS.map((p) => (
            <option key={p.days} value={p.days}>
              {p.label}
            </option>
          ))}
        </select>
        <select className={controlClass} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Vrsta lica">
          <option value="">Fizička i pravna lica</option>
          {PERSON_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-slate-500">
          Lead se računa od prvog kontakta (prva aktivnost u lemlist-u ili dan unosa), a ponuda od dana kada je napravljena.
        </span>
      </div>
      <ErrorNote text={error} />
      {!stats ? (
        !error && <p className="text-sm text-slate-500">Učitavam statistiku…</p>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-500">{card.label}</div>
                <div className="mt-1 text-xl font-bold">{card.value}</div>
                {card.sub && <div className="text-xs text-slate-500">{card.sub}</div>}
              </div>
            ))}
          </div>

          <Funnel
            title="Po kanalu"
            hint="Procenti su udeo u leadovima tog izvora."
            rows={stats.channels}
            first={(row) => {
              const direction = LEAD_DIRECTIONS.find((d) => d.id === row.direction);
              return (
                <span className="flex items-center gap-2">
                  {channelLabel(row.key)}
                  {direction && <Badge tone={direction.tone}>{direction.label}</Badge>}
                </span>
              );
            }}
          />
          <Funnel title="Po lemlist kampanji" hint="Samo leadovi koji su došli kroz kampanju." rows={stats.campaigns} first={(row) => row.key} />

          <div className="grid gap-6 lg:grid-cols-2">
            <section>
              <h3 className="mb-2 text-sm font-bold">Razlozi odbijanja</h3>
              {stats.lostReasons.length === 0 ? (
                <Empty>Nema odbijenih ponuda u ovom periodu.</Empty>
              ) : (
                <div className={tableWrap}>
                  <table className="w-full">
                    <tbody>
                      {stats.lostReasons.map((r) => (
                        <tr key={r.reason} className="border-t border-slate-100 first:border-t-0">
                          <td className={td}>{r.reason}</td>
                          <Cell n={r.count} of={stats.offers.rejected} />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section>
              <h3 className="mb-2 text-sm font-bold">Kako su ponude napravljene</h3>
              {stats.origins.length === 0 ? (
                <Empty>Nema ponuda u ovom periodu.</Empty>
              ) : (
                <div className={tableWrap}>
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className={th}>Način</th>
                        <th className={`${th} text-right`}>Napravljeno</th>
                        <th className={`${th} text-right`}>Prihvaćeno</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.origins.map((r) => (
                        <tr key={r.origin} className="border-t border-slate-100">
                          <td className={td}>{ORIGIN_LABEL[r.origin] ?? r.origin}</td>
                          <td className={`${td} text-right tabular-nums`}>{r.made}</td>
                          <Cell n={r.accepted} of={r.made} />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
