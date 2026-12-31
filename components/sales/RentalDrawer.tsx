"use client";

import { useState } from "react";
import { addMonths, deadlineText, rentalDeadlines } from "@/lib/sales/deadlines";
import { RENTAL_STATUSES, RENTAL_TYPES, TIRE_SETS, type Client, type Rental, type TireSet } from "@/lib/sales/types";
import RentalLog from "./RentalLog";
import { Drawer, ErrorNote, LEVEL_TEXT, NotesField, SectionTitle, SelectField, TextField, api, dangerButton, fmtDate, primaryButton } from "./ui";

const str = (n: number | null | undefined) => (n == null ? "" : String(n));

const numOrNull = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export default function RentalDrawer({
  rental,
  clients,
  presetClientId,
  onClose,
  onChanged,
}: {
  /** null creates a new rental. */
  rental: Rental | null;
  clients: Client[];
  presetClientId?: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [form, setForm] = useState({
    clientId: rental?.clientId ?? presetClientId ?? clients[0]?.id ?? "",
    rentalType: rental?.rentalType ?? "car_subscription",
    status: rental?.status ?? "priprema",
    vehicle: rental?.vehicle ?? "",
    plate: rental?.plate ?? "",
    vin: rental?.vin ?? "",
    startDate: rental?.startDate ?? "",
    endDate: rental?.endDate ?? "",
    termMonths: str(rental?.termMonths),
    monthlyRateEur: str(rental?.monthlyRateEur),
    depositEur: str(rental?.depositEur),
    contractedKm: str(rental?.contractedKm),
    packageName: rental?.packageName ?? "",
    offerNumber: rental?.offerNumber ?? "",
    contractNumber: rental?.contractNumber ?? "",
    notes: rental?.notes ?? "",
    currentKm: str(rental?.currentKm),
    registrationExpires: rental?.registrationExpires ?? "",
    kaskoExpires: rental?.kaskoExpires ?? "",
    servicePlace: rental?.servicePlace ?? "",
    serviceIntervalKm: str(rental?.serviceIntervalKm),
    serviceIntervalMonths: str(rental?.serviceIntervalMonths),
    lastServiceDate: rental?.lastServiceDate ?? "",
    lastServiceKm: str(rental?.lastServiceKm),
    tiresOn: (rental?.tiresOn ?? "") as TireSet,
    tirePlace: rental?.tirePlace ?? "",
    tireHotel: rental?.tireHotel ?? "",
    tireStored: rental?.tireStored ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  type Key = keyof typeof form;
  const set = (key: Key) => (value: string) =>
    setForm((f) => {
      const next = { ...f, [key]: value };
      // Fill the end date from start + term until someone types an end date themselves.
      if ((key === "startDate" || key === "termMonths") && next.startDate && Number(next.termMonths) > 0) {
        const auto = f.startDate && Number(f.termMonths) > 0 ? addMonths(f.startDate, Number(f.termMonths)) : "";
        if (!f.endDate || f.endDate === auto) next.endDate = addMonths(next.startDate, Number(next.termMonths));
      }
      return next;
    });

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Greška.");
    } finally {
      setBusy(false);
    }
  }

  /** A log entry changed the rental on the server; bring those fields into the open form. */
  function fromLog(r: Rental) {
    setForm((f) => ({
      ...f,
      currentKm: str(r.currentKm),
      registrationExpires: r.registrationExpires ?? "",
      kaskoExpires: r.kaskoExpires ?? "",
      servicePlace: r.servicePlace,
      lastServiceDate: r.lastServiceDate ?? "",
      lastServiceKm: str(r.lastServiceKm),
      tiresOn: r.tiresOn,
    }));
    onChanged();
  }

  // Deadlines follow what is typed, before saving.
  const deadlines = rental
    ? rentalDeadlines({
        ...rental,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        currentKm: numOrNull(form.currentKm),
        registrationExpires: form.registrationExpires || null,
        kaskoExpires: form.kaskoExpires || null,
        serviceIntervalKm: numOrNull(form.serviceIntervalKm),
        serviceIntervalMonths: numOrNull(form.serviceIntervalMonths),
        lastServiceDate: form.lastServiceDate || null,
        lastServiceKm: numOrNull(form.lastServiceKm),
        tiresOn: form.tiresOn,
      })
    : [];

  return (
    <Drawer title={rental ? `Najam: ${rental.vehicle}` : "Novi najam"} onClose={onClose}>
      {rental && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 text-xs font-semibold text-slate-500">Rokovi</div>
          {deadlines.length === 0 ? (
            <p className="text-sm text-slate-500">Popunite deo „Praćenje vozila“ ispod da bi se ovde pojavili rokovi.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {deadlines.map((d) => (
                <li key={d.kind} className="flex flex-wrap justify-between gap-x-3">
                  <span>{d.action}</span>
                  <span className={LEVEL_TEXT[d.level]}>
                    {d.dueDate && `${fmtDate(d.dueDate)} `}
                    <span className="font-normal">({deadlineText(d)})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {!rental && (
          <SelectField
            label="Klijent"
            wide
            value={form.clientId}
            onChange={set("clientId")}
            options={clients.map((c) => ({ id: c.id, label: c.name }))}
          />
        )}
        <SelectField label="Vrsta najma" value={form.rentalType} onChange={set("rentalType")} options={RENTAL_TYPES} />
        <SelectField label="Status" value={form.status} onChange={set("status")} options={RENTAL_STATUSES} />
        <TextField label="Vozilo" value={form.vehicle} onChange={set("vehicle")} wide placeholder="npr. Škoda Octavia 2.0 TDI" />
        <TextField label="Registracija" value={form.plate} onChange={set("plate")} />
        <TextField label="Broj šasije" value={form.vin} onChange={set("vin")} />
        <TextField label="Početak" type="date" value={form.startDate} onChange={set("startDate")} />
        <TextField label="Trajanje (meseci)" type="number" value={form.termMonths} onChange={set("termMonths")} />
        <TextField label="Kraj" type="date" value={form.endDate} onChange={set("endDate")} />
        <TextField label="Mesečna rata (€)" type="number" value={form.monthlyRateEur} onChange={set("monthlyRateEur")} />
        <TextField label="Depozit ili učešće (€)" type="number" value={form.depositEur} onChange={set("depositEur")} />
        <TextField label="Ugovorena kilometraža" type="number" value={form.contractedKm} onChange={set("contractedKm")} />
        <TextField label="Paket" value={form.packageName} onChange={set("packageName")} />
        <TextField label="Broj ponude" value={form.offerNumber} onChange={set("offerNumber")} />
        <TextField label="Broj ugovora" value={form.contractNumber} onChange={set("contractNumber")} />

        <SectionTitle>Praćenje vozila</SectionTitle>
        <TextField label="Trenutna kilometraža" type="number" value={form.currentKm} onChange={set("currentKm")} />
        <TextField label="Registracija ističe" type="date" value={form.registrationExpires} onChange={set("registrationExpires")} />
        <TextField label="Kasko ističe" type="date" value={form.kaskoExpires} onChange={set("kaskoExpires")} />
        <TextField label="Servis (gde se vozi)" value={form.servicePlace} onChange={set("servicePlace")} placeholder="naziv i adresa servisa" />
        <TextField label="Servis na svakih (km)" type="number" value={form.serviceIntervalKm} onChange={set("serviceIntervalKm")} />
        <TextField label="Servis na svakih (meseci)" type="number" value={form.serviceIntervalMonths} onChange={set("serviceIntervalMonths")} />
        <TextField label="Poslednji servis (datum)" type="date" value={form.lastServiceDate} onChange={set("lastServiceDate")} />
        <TextField label="Poslednji servis (km)" type="number" value={form.lastServiceKm} onChange={set("lastServiceKm")} />

        <SectionTitle>Gume</SectionTitle>
        <SelectField label="Trenutno na vozilu" value={form.tiresOn} onChange={set("tiresOn")} options={TIRE_SETS} />
        <TextField label="Vulkanizer (gde se menjaju)" value={form.tirePlace} onChange={set("tirePlace")} />
        <TextField label="Hotel za gume" value={form.tireHotel} onChange={set("tireHotel")} placeholder="naziv i lokacija" />
        <TextField label="Šta stoji u hotelu" value={form.tireStored} onChange={set("tireStored")} placeholder="npr. zimske Michelin 205/55 R16" />

        <NotesField value={form.notes} onChange={set("notes")} />
      </div>
      <ErrorNote text={error} />
      <div className="mt-4 flex items-center gap-2">
        <button
          className={primaryButton}
          disabled={busy}
          onClick={() =>
            run(() => (rental ? api(`/api/sales/rentals/${rental.id}`, "PATCH", form) : api("/api/sales/rentals", "POST", form)))
          }
        >
          {rental ? "Sačuvaj" : "Dodaj najam"}
        </button>
        {rental && (
          <button
            className={`${dangerButton} ml-auto`}
            disabled={busy}
            onClick={() => window.confirm("Obrisati ovaj najam?") && run(() => api(`/api/sales/rentals/${rental.id}`, "DELETE"))}
          >
            Obriši
          </button>
        )}
      </div>
      {rental && <RentalLog rental={rental} onRental={fromLog} />}
    </Drawer>
  );
}
