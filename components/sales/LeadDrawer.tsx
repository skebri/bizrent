"use client";

import { useEffect, useState } from "react";
import {
  CLIENT_KINDS,
  DD_CHECKS,
  DD_STATUSES,
  PERSON_KINDS,
  LEAD_CHANNELS,
  LEAD_STAGES,
  activityLabel,
  leadName,
  type ClientKind,
  type DdStatus,
  type PersonKind,
  type Lead,
  type LeadActivity,
  type LeadStage,
  type LemlistCampaign,
} from "@/lib/sales/types";
import LeadConversation from "./LeadConversation";
import {
  DdBadge,
  Drawer,
  Field,
  SectionTitle,
  inputClass,
  ErrorNote,
  NotesField,
  SelectField,
  TextField,
  api,
  dangerButton,
  fmtDateTime,
  primaryButton,
  secondaryButton,
} from "./ui";

const blank = {
  firstName: "",
  lastName: "",
  email: "",
  companyName: "",
  jobTitle: "",
  phone: "",
  linkedinUrl: "",
  notes: "",
  stage: "novi" as LeadStage,
  channel: "",
  direction: "",
  personKind: "pravno" as PersonKind,
  ddStatus: "nije_uradjen" as DdStatus,
  ddChecks: [] as string[],
  ddNote: "",
  ddReference: "",
};

export default function LeadDrawer({
  lead,
  campaigns,
  lemlistReady,
  composeOfferId,
  onClose,
  onChanged,
  onOpenClient,
}: {
  /** null creates a new lead. */
  lead: Lead | null;
  campaigns: LemlistCampaign[];
  lemlistReady: boolean;
  composeOfferId?: string;
  onClose: () => void;
  onChanged: () => void;
  onOpenClient: (clientId: string) => void;
}) {
  const [form, setForm] = useState(() =>
    lead
      ? {
          firstName: lead.firstName,
          lastName: lead.lastName,
          email: lead.email ?? "",
          companyName: lead.companyName,
          jobTitle: lead.jobTitle,
          phone: lead.phone,
          linkedinUrl: lead.linkedinUrl,
          notes: lead.notes,
          stage: lead.stage,
          channel: lead.channel ?? "",
          direction: lead.direction ?? "",
          personKind: lead.personKind,
          ddStatus: lead.ddStatus,
          ddChecks: lead.ddChecks,
          ddNote: lead.ddNote,
          ddReference: lead.ddReference,
        }
      : blank,
  );
  const [campaignId, setCampaignId] = useState("");
  const [activities, setActivities] = useState<LeadActivity[] | null>(null);
  const [checkpointReady, setCheckpointReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const [clientKind, setClientKind] = useState<ClientKind>("pravno");
  const [clientName, setClientName] = useState("");
  const set = (key: Exclude<keyof typeof blank, "ddChecks">) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (!lead) return;
    let live = true;
    api<{ activities: LeadActivity[]; checkpointReady?: boolean }>(`/api/sales/leads/${lead.id}`)
      .then((d) => {
        if (!live) return;
        setActivities(d.activities);
        setCheckpointReady(Boolean(d.checkpointReady));
      })
      .catch(() => live && setActivities([]));
    return () => {
      live = false;
    };
  }, [lead]);

  async function run(action: () => Promise<unknown>, close = true) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      if (close) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Greška.");
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(() => {
      const { stage, ...fields } = form;
      if (!lead) return api("/api/sales/leads", "POST", { ...form, campaignId: campaignId || undefined });
      // The stage is sent only when it was changed, so saving other fields keeps it under lemlist's control.
      return api(`/api/sales/leads/${lead.id}`, "PATCH", stage === lead.stage ? fields : form);
    });

  const convert = () =>
    run(async () => {
      const { client } = await api<{ client: { id: string } }>("/api/sales/clients", "POST", {
        leadId: lead!.id,
        kind: clientKind,
        name: clientName,
        contactPerson: [form.firstName, form.lastName].filter(Boolean).join(" "),
        email: form.email,
        phone: form.phone,
      });
      onOpenClient(client.id);
    }, false);

  const activeCampaigns = campaigns.filter((c) => c.status !== "archived" && c.status !== "ended");

  return (
    <Drawer title={lead ? leadName(lead) : "Novi lead"} onClose={onClose}>
      {lead?.lemlistCampaignName && (
        <div className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          lemlist kampanja: <b>{lead.lemlistCampaignName}</b>
          {lead.lemlistState && <> · stanje: {activityLabel(lead.lemlistState)}</>}
          {lead.emailStatus && <> · email: {lead.emailStatus}</>}
        </div>
      )}
      {lead && <LeadConversation lead={lead} composeOfferId={composeOfferId} onChanged={onChanged} />}
      {lead?.syncError && <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{lead.syncError}</div>}

      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Ime" value={form.firstName} onChange={set("firstName")} />
        <TextField label="Prezime" value={form.lastName} onChange={set("lastName")} />
        <TextField label="Email" type="email" value={form.email} onChange={set("email")} />
        <TextField label="Telefon" value={form.phone} onChange={set("phone")} />
        <SelectField
          label="Vrsta lica"
          value={form.personKind}
          onChange={(v) => setForm((f) => ({ ...f, personKind: v, ddChecks: [], ddStatus: "nije_uradjen" }))}
          options={PERSON_KINDS}
        />
        <TextField label={form.personKind === "pravno" ? "Firma" : "Firma (ako postoji)"} value={form.companyName} onChange={set("companyName")} />
        <TextField label="Pozicija" value={form.jobTitle} onChange={set("jobTitle")} />
        <TextField label="LinkedIn" value={form.linkedinUrl} onChange={set("linkedinUrl")} wide />
        <SelectField
          label="Izvor (kanal)"
          value={form.channel}
          onChange={set("channel")}
          options={[{ id: "", label: "Nepoznat" }, ...LEAD_CHANNELS]}
        />
        <SelectField
          label="Smer"
          value={form.direction}
          onChange={set("direction")}
          options={[{ id: "", label: "Nepoznat" }, { id: "inbound", label: "Dolazni: javio se sam" }, { id: "outbound", label: "Odlazni: mi smo kontaktirali" }]}
        />
        <SelectField label="Status" value={form.stage} onChange={(v) => setForm((f) => ({ ...f, stage: v }))} options={LEAD_STAGES} />
        {!lead && lemlistReady && (
          <SelectField
            label="Dodaj u lemlist kampanju"
            value={campaignId}
            onChange={setCampaignId}
            options={[{ id: "", label: "Ne dodaji" }, ...activeCampaigns.map((c) => ({ id: c.id, label: c.name }))]}
          />
        )}
        <NotesField value={form.notes} onChange={set("notes")} />
      </div>
      <SectionTitle>Due diligence</SectionTitle>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <DdBadge status={form.ddStatus} />
        {lead?.ddCheckedAt && (
          <span>
            {fmtDateTime(lead.ddCheckedAt)}
            {lead.ddCheckedBy && ` · ${lead.ddCheckedBy}`}
            {lead.ddSource === "checkpoint" && " · Checkpoint"}
          </span>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Status provere" value={form.ddStatus} onChange={(v) => setForm((f) => ({ ...f, ddStatus: v }))} options={DD_STATUSES.map((d) => ({ id: d.id, label: d.short }))} />
        <TextField label="Broj izveštaja (Checkpoint)" value={form.ddReference} onChange={set("ddReference")} />
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold text-slate-600">
            Šta je provereno ({form.personKind === "pravno" ? "pravno lice" : "fizičko lice"})
          </span>
          <div className="space-y-1">
            {DD_CHECKS[form.personKind].map((check) => (
              <label key={check.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.ddChecks.includes(check.id)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, ddChecks: e.target.checked ? [...f.ddChecks, check.id] : f.ddChecks.filter((id) => id !== check.id) }))
                  }
                />
                {check.label}
              </label>
            ))}
          </div>
        </div>
        <Field label="Nalaz provere" wide>
          <textarea className={inputClass} rows={2} value={form.ddNote} onChange={(e) => set("ddNote")(e.target.value)} />
        </Field>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {checkpointReady
          ? "Checkpoint ključ je podešen, ali automatska provera još nije povezana. Rezultat se upisuje ručno."
          : "Automatska provera kroz Checkpoint još nije povezana. Rezultat se za sada upisuje ručno."}
      </p>
      {lead?.stageManual && lead.lemlistLeadId && (
        <p className="mt-2 text-xs text-slate-500">
          Status je postavljen ručno, pa ga lemlist više ne menja.{" "}
          <button
            className="font-semibold text-blue-700 hover:underline"
            disabled={busy}
            onClick={() => run(() => api(`/api/sales/leads/${lead.id}`, "PATCH", { stageManual: false }))}
          >
            Vrati na automatski
          </button>
        </p>
      )}
      <ErrorNote text={error} />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className={primaryButton} disabled={busy} onClick={save}>
          {lead ? "Sačuvaj" : "Dodaj lead"}
        </button>
        {lead && !lead.clientId && !converting && (
          <button
            className={secondaryButton}
            disabled={busy}
            onClick={() => {
              setClientName(form.companyName || [form.firstName, form.lastName].filter(Boolean).join(" "));
              setClientKind(form.personKind);
              setConverting(true);
            }}
          >
            Pretvori u klijenta
          </button>
        )}
        {lead?.clientId && (
          <button className={secondaryButton} onClick={() => onOpenClient(lead.clientId!)}>
            Otvori klijenta: {lead.clientName}
          </button>
        )}
        {lead && (
          <button
            className={`${dangerButton} ml-auto`}
            disabled={busy}
            onClick={() => {
              if (window.confirm("Obrisati lead iz panela? U lemlist-u ostaje.")) {
                run(() => api(`/api/sales/leads/${lead.id}`, "DELETE"));
              }
            }}
          >
            Obriši
          </button>
        )}
      </div>

      {converting && (
        <div className="mt-4 rounded-xl border border-slate-200 p-4">
          <div className="mb-3 text-sm font-bold">Novi klijent</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Naziv klijenta" value={clientName} onChange={setClientName} />
            <SelectField label="Vrsta" value={clientKind} onChange={setClientKind} options={CLIENT_KINDS} />
          </div>
          <div className="mt-3 flex gap-2">
            <button className={primaryButton} disabled={busy || !clientName.trim()} onClick={convert}>
              Napravi klijenta
            </button>
            <button className={secondaryButton} onClick={() => setConverting(false)}>
              Odustani
            </button>
          </div>
        </div>
      )}

      {lead && (
        <div className="mt-6">
          <h3 className="mb-2 text-sm font-bold">Aktivnosti iz lemlist-a</h3>
          {activities === null ? (
            <p className="text-sm text-slate-500">Učitavam…</p>
          ) : activities.length === 0 ? (
            <p className="text-sm text-slate-500">Još nema aktivnosti.</p>
          ) : (
            <ul className="space-y-2">
              {activities.map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <span className="w-32 shrink-0 text-slate-500">{fmtDateTime(a.createdAt)}</span>
                  <span>
                    <b>{activityLabel(a.type)}</b>
                    {a.subject && <span className="text-slate-600"> · {a.subject}</span>}
                    {a.campaignName && <span className="text-slate-500"> ({a.campaignName})</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Drawer>
  );
}
