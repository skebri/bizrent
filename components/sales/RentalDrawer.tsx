"use client";

import { useState } from "react";
import { RENTAL_STATUSES, RENTAL_TYPES, type Client, type Rental } from "@/lib/sales/types";
import { Drawer, ErrorNote, NotesField, SelectField, TextField, api, dangerButton, primaryButton } from "./ui";

const str = (n: number | null | undefined) => (n == null ? "" : String(n));

/** Adds the term to the start date, the way a contract counts months. */
function addMonths(start: string, months: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, d));
  // A start on the 31st must not spill into the month after a shorter one.
  if (end.getUTCDate() !== d) end.setUTCDate(0);
  return end.toISOString().slice(0, 10);
}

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

  return (
    <Drawer title={rental ? `Najam: ${rental.vehicle}` : "Novi najam"} onClose={onClose}>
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
    </Drawer>
  );
}
