"use client";

import { useState } from "react";
import { CLIENT_KINDS, RENTAL_STATUSES, RENTAL_TYPES, type Client, type Rental } from "@/lib/sales/types";
import {
  Badge,
  Drawer,
  ErrorNote,
  NotesField,
  SelectField,
  TextField,
  api,
  dangerButton,
  eur,
  fmtDate,
  primaryButton,
  secondaryButton,
} from "./ui";

export default function ClientDrawer({
  client,
  rentals,
  onClose,
  onChanged,
  onOpenRental,
  onNewRental,
  onOpenLead,
}: {
  /** null creates a new client. */
  client: Client | null;
  rentals: Rental[];
  onClose: () => void;
  onChanged: () => void;
  onOpenRental: (rental: Rental) => void;
  onNewRental: (clientId: string) => void;
  onOpenLead: (leadId: string) => void;
}) {
  const [form, setForm] = useState({
    kind: client?.kind ?? "pravno",
    name: client?.name ?? "",
    pib: client?.pib ?? "",
    mb: client?.mb ?? "",
    contactPerson: client?.contactPerson ?? "",
    email: client?.email ?? "",
    phone: client?.phone ?? "",
    address: client?.address ?? "",
    notes: client?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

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
    <Drawer title={client ? client.name : "Novi klijent"} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Naziv" value={form.name} onChange={set("name")} />
        <SelectField label="Vrsta" value={form.kind} onChange={set("kind")} options={CLIENT_KINDS} />
        {form.kind !== "fizicko" && (
          <>
            <TextField label="PIB" value={form.pib} onChange={set("pib")} />
            <TextField label="Matični broj" value={form.mb} onChange={set("mb")} />
          </>
        )}
        <TextField label="Kontakt osoba" value={form.contactPerson} onChange={set("contactPerson")} />
        <TextField label="Telefon" value={form.phone} onChange={set("phone")} />
        <TextField label="Email" type="email" value={form.email} onChange={set("email")} />
        <TextField label="Adresa" value={form.address} onChange={set("address")} />
        <NotesField value={form.notes} onChange={set("notes")} />
      </div>
      <ErrorNote text={error} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          className={primaryButton}
          disabled={busy}
          onClick={() =>
            run(() => (client ? api(`/api/sales/clients/${client.id}`, "PATCH", form) : api("/api/sales/clients", "POST", form)))
          }
        >
          {client ? "Sačuvaj" : "Dodaj klijenta"}
        </button>
        {client?.leadId && (
          <button className={secondaryButton} onClick={() => onOpenLead(client.leadId!)}>
            Otvori lead
          </button>
        )}
        {client && (
          <button
            className={`${dangerButton} ml-auto`}
            disabled={busy}
            onClick={() => {
              const warn = rentals.length ? ` Briše se i ${rentals.length} najmova ovog klijenta.` : "";
              if (window.confirm(`Obrisati klijenta?${warn}`)) run(() => api(`/api/sales/clients/${client.id}`, "DELETE"));
            }}
          >
            Obriši
          </button>
        )}
      </div>

      {client && (
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-bold">Najmovi</h3>
            <button className={secondaryButton} onClick={() => onNewRental(client.id)}>
              Novi najam
            </button>
          </div>
          {rentals.length === 0 ? (
            <p className="text-sm text-slate-500">Klijent još nema najmova.</p>
          ) : (
            <ul className="space-y-2">
              {rentals.map((r) => {
                const status = RENTAL_STATUSES.find((s) => s.id === r.status);
                return (
                  <li key={r.id}>
                    <button
                      onClick={() => onOpenRental(r)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-left text-sm hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <b>{r.vehicle}</b>
                        <Badge tone={status?.tone}>{status?.label}</Badge>
                      </div>
                      <div className="mt-1 text-slate-600">
                        {RENTAL_TYPES.find((t) => t.id === r.rentalType)?.label}
                        {r.startDate && ` · ${fmtDate(r.startDate)} do ${fmtDate(r.endDate) || "?"}`}
                        {r.monthlyRateEur != null && ` · ${eur(r.monthlyRateEur)} mesečno`}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Drawer>
  );
}
