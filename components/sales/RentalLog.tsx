"use client";

import { useEffect, useState } from "react";
import { addMonths, todayIso } from "@/lib/sales/deadlines";
import { EVENT_KINDS, TIRE_SETS, type Rental, type RentalEvent, type RentalEventKind, type TireSet } from "@/lib/sales/types";
import { Badge, ErrorNote, SelectField, TextField, api, eur, fmtDate, secondaryButton } from "./ui";

const blank = (rental: Rental) => ({
  kind: "servis" as RentalEventKind,
  date: todayIso(),
  km: "",
  place: rental.servicePlace,
  costEur: "",
  note: "",
  validUntil: "",
  tiresOn: "" as TireSet,
});

/** What was done on the car and when. Adding an entry moves the rental's deadlines on. */
export default function RentalLog({ rental, onRental }: { rental: Rental; onRental: (r: Rental) => void }) {
  const [events, setEvents] = useState<RentalEvent[] | null>(null);
  const [form, setForm] = useState(() => blank(rental));
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<{ events: RentalEvent[] }>(`/api/sales/rentals/${rental.id}/events`)
      .then((r) => live && setEvents(r.events))
      .catch((err) => live && setError(err instanceof Error ? err.message : "Greška."));
    return () => {
      live = false;
    };
  }, [rental.id]);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "kind") {
        // Suggest the usual place and the usual one-year validity for the chosen kind.
        next.place = value === "servis" ? rental.servicePlace : value === "gume" ? rental.tirePlace : "";
        next.tiresOn = value === "gume" ? (rental.tiresOn === "letnje" ? "zimske" : rental.tiresOn === "zimske" ? "letnje" : "") : "";
      }
      if ((key === "kind" || key === "date") && (next.kind === "registracija" || next.kind === "kasko")) {
        next.validUntil = next.date ? addMonths(next.date, 12) : "";
      }
      return next;
    });

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ events: RentalEvent[]; rental: Rental }>(`/api/sales/rentals/${rental.id}/events`, "POST", {
        kind: form.kind,
        date: form.date,
        km: form.km,
        place: form.place,
        costEur: form.costEur,
        note: form.note,
        validUntil: form.kind === "registracija" || form.kind === "kasko" ? form.validUntil : undefined,
        tiresOn: form.kind === "gume" && form.tiresOn ? form.tiresOn : undefined,
      });
      setEvents(res.events);
      onRental(res.rental);
      setForm(blank(res.rental));
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Greška.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Obrisati ovaj unos iz dnevnika?")) return;
    try {
      const res = await api<{ events: RentalEvent[] }>(`/api/sales/rentals/${rental.id}/events/${id}`, "DELETE");
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Greška.");
    }
  }

  return (
    <div className="mt-6 border-t border-slate-200 pt-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-bold">Dnevnik vozila</h3>
        {!adding && (
          <button className={secondaryButton} onClick={() => setAdding(true)}>
            Dodaj unos
          </button>
        )}
      </div>

      {adding && (
        <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label="Šta je urađeno" value={form.kind} onChange={set("kind")} options={EVENT_KINDS} />
            <TextField label="Datum" type="date" value={form.date} onChange={set("date")} />
            <TextField label="Kilometraža" type="number" value={form.km} onChange={set("km")} />
            <TextField label="Cena (€)" type="number" value={form.costEur} onChange={set("costEur")} />
            {(form.kind === "registracija" || form.kind === "kasko") && (
              <TextField label="Važi do" type="date" value={form.validUntil} onChange={set("validUntil")} />
            )}
            {form.kind === "gume" && (
              <SelectField label="Gume sada na vozilu" value={form.tiresOn} onChange={set("tiresOn")} options={TIRE_SETS} />
            )}
            <TextField label="Gde" value={form.place} onChange={set("place")} wide={form.kind === "servis" || form.kind === "ostalo"} />
            <TextField label="Napomena" value={form.note} onChange={set("note")} wide />
          </div>
          <div className="mt-3 flex gap-2">
            <button className={secondaryButton} disabled={busy} onClick={add}>
              Sačuvaj unos
            </button>
            <button className="px-3 text-sm text-slate-500 hover:underline" onClick={() => setAdding(false)}>
              Odustani
            </button>
          </div>
        </div>
      )}
      <ErrorNote text={error} />

      {events === null ? (
        !error && <p className="text-sm text-slate-500">Učitavam…</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-slate-500">Još nema unosa. Kad se uradi servis, registracija ili zamena guma, dodajte unos i rokovi se sami pomeraju.</p>
      ) : (
        <ul className="space-y-2">
          {events.map((e) => {
            const kind = EVENT_KINDS.find((k) => k.id === e.kind);
            return (
              <li key={e.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{fmtDate(e.date)}</b>
                    <Badge tone={kind?.tone}>{kind?.label ?? e.kind}</Badge>
                    {e.km != null && <span className="text-slate-600">{e.km.toLocaleString("sr-RS")} km</span>}
                    {e.costEur != null && <span className="text-slate-600">{eur(e.costEur)}</span>}
                  </div>
                  {(e.place || e.note) && <div className="mt-1 text-slate-600">{[e.place, e.note].filter(Boolean).join(" · ")}</div>}
                </div>
                <button className="text-xs text-slate-400 hover:text-red-700" onClick={() => void remove(e.id)} aria-label="Obriši unos">
                  Obriši
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
