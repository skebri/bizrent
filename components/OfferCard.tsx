"use client";

import { useRef, useState, useEffect } from "react";
import type { Offer } from "@/lib/types";

const eur = (n: number) => n.toLocaleString("sr-RS", { maximumFractionDigits: 2 }) + " €";
const num = (n: number) => n.toLocaleString("sr-RS");

function Spec({ label, value }: { label: string; value: string | number | null }) {
  if (value == null || value === "") return null;
  return (
    <div>
      {label}: <b>{value}</b>
    </div>
  );
}

/** The client-facing document. Follows BizRent's two-page "Car Subscription" offer template. */
export function OfferDocument({ offer, photo }: { offer: Offer; photo: string | null }) {
  const { car } = offer;
  const page =
    "offer-page relative mx-auto w-full max-w-[210mm] overflow-hidden bg-white pl-[18mm] pr-[14mm] py-[12mm] font-sans text-[15px] leading-snug text-black";
  const band = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/offer-band.jpg" alt="" className="absolute bottom-0 left-0 top-0 h-full w-[9mm] object-fill" />
  );
  return (
    <div className="offer-document">
      <section className={page}>
        {band}
        <div className="flex items-start justify-between">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/bizrent-logo.jpg" alt="BIZ RENT" className="-ml-3 h-7" />
            <div className="mt-1 text-[11px] font-bold leading-tight">
              Biz rent sharing economy doo
              <br />
              PIB-111265460
              <br />
              MB-21452092
              <br />
              Bulevar JNA 123V, Beograd, Voždovac
            </div>
          </div>
          <div className="pt-2 text-2xl font-bold uppercase tracking-widest">{car.brand}</div>
        </div>

        <h1 className="mt-10 text-center text-2xl font-bold">
          {offer.productTitle} (Ponuda br. {offer.offerNumber})
        </h1>
        {offer.clientName && <div className="mt-1 text-center text-sm">Klijent: {offer.clientName}</div>}

        <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-0.5 text-[17px]">
          <Spec label="Marka" value={car.brand} />
          <Spec label="Model" value={car.model} />
          <Spec label="Zapremina motora" value={car.engineCcm != null ? `${num(car.engineCcm)}ccm` : null} />
          <Spec label="Snaga motora" value={car.powerKw != null ? `${car.powerKw}kW` : null} />
          <Spec label="Gorivo" value={car.fuel} />
          <Spec label="Menjač" value={car.gearbox} />
          <Spec label="Godina proizvodnje" value={car.year} />
          <Spec label="Boja" value={car.color} />
          <Spec label="Broj sedišta" value={car.seats} />
          <Spec label="Kilometraža" value={car.mileageKm != null ? `${num(car.mileageKm)}km` : null} />
        </div>

        <div className="my-8 flex h-[90mm] items-center justify-center">
          {(photo ?? car.imageUrl) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo ?? car.imageUrl ?? ""} alt="" referrerPolicy="no-referrer" className="max-h-full max-w-full rounded object-contain" />
          )}
        </div>

        {offer.serviceLevel === "full" && (
          <>
        <h2 className="text-lg font-bold text-[#4a86c8]">Održavanje i servis:</h2>
        <p className="text-justify font-bold">
          Servisni interval je na svakih {num(offer.serviceIntervalKm)}km ili najkasnije godinu dana, u zavisnosti od
          toga šta pre nastupi. Sve dodatne informacije koje klijent želi da zna može pročitati u servisnoj knjižici i
          uputstvu za korišćenje vozila koje se daje uz svaki auto ili kontaktirati{" "}
          <i className="text-[#4a86c8]">Mobility Manager-a</i>.
        </p>
          </>
        )}
      </section>

      <section className={page + " offer-page-break"}>
        {band}
        <h2 className="text-lg font-bold text-[#4a86c8]">Ponuda:</h2>
        <ul className="ml-6 mt-1 space-y-0.5 text-[17px]">
          {offer.summary.map((line, i) => (
            <li key={i}>
              ➢ {line.label}: <b>{line.value}</b> {line.suffix}
            </li>
          ))}
        </ul>

        <h3 className="mt-8 text-center text-lg font-bold text-[#4a86c8]">{offer.packageName}</h3>
        <ul className="mt-5 space-y-4">
          {offer.packageItems.map((item, i) => (
            <li key={i} className="flex gap-3">
              <span>•</span>
              <div>
                <div className="font-bold">{item.title}</div>
                <div className="whitespace-pre-line">{item.text}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {car.equipment.length > 0 && (
        <section className={page + " offer-page-break offer-page-flow"}>
          {band}
          <h3 className="text-center text-lg font-bold text-[#4a86c8]">OPREMA</h3>
          <ul className="mt-4 columns-2 gap-8 text-[13px]">
            {car.equipment.map((e, i) => (
              <li key={i} className="flex gap-2">
                <span>•</span>
                <span>{e}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export async function downloadDocx(offer: Offer, photo: string | null): Promise<"ok" | "no-photo"> {
  const res = await fetch("/api/offer-docx", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(photo ? { ...offer, photoBase64: photo.split(",")[1] } : offer),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `Ponuda ${offer.offerNumber} - ${offer.car.brand} ${offer.car.model}.docx`.replace(/[\\/:*?"<>|]/g, "");
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return res.headers.get("X-Offer-Photo") === "missing" ? "no-photo" : "ok";
}

export default function OfferCard({
  offer,
  printable,
  leadId,
  leadName,
  documentPhoto,
  onPhoto,
  initialPhoto,
}: {
  offer: Offer;
  printable: boolean;
  /** When the offer is being made for a lead from the sales panel. */
  leadId?: string;
  leadName?: string;
  /** Vehicle photo found in an uploaded quote. Used when the car has no listing photo. */
  documentPhoto?: string | null;
  /** Tells the chat which photo this card ended up with, for saving several offers at once. */
  onPhoto?: (photo: string | null) => void;
  /** The photo stored with the offer, after it was changed in the editor. */
  initialPhoto?: string | null;
}) {
  const [state, setState] = useState<"idle" | "busy" | "error" | "no-photo" | "save-error">("idle");
  const [chosenPhoto, setPhoto] = useState<string | null>(initialPhoto ?? null);
  const photo = chosenPhoto ?? (offer.car.imageUrl ? null : (documentPhoto ?? null));
  const photoRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    onPhoto?.(photo);
    // Only the photo itself matters here; the callback is recreated on every render of the chat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    setPhoto(canvas.toDataURL("image/jpeg", 0.88));
    setState("idle");
  }
  const rate = `${num(offer.monthlyRateEur)} € ${offer.rateSuffix}`;
  const extra = offer.summary.filter((l) => !["Period najma", "Ugovorena kilometraža"].includes(l.label) && !l.label.startsWith("Mesečna rata"));
  return (
    <div className={"rounded-card border border-card-line bg-white " + (printable ? "print-flow" : "no-print")}>
      <div className="no-print border-b border-line p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {offer.isDraft ? "Nacrt ponude" : "Ponuda"} {offer.offerNumber} · {offer.productTitle}
              {offer.clientName ? ` · ${offer.clientName}` : ""}
            </div>
            <div className="mt-1 text-lg font-bold">
              {offer.car.brand} {offer.car.model}
            </div>
            <div className="text-sm text-ink-muted">
              {offer.termMonths} meseci · {num(offer.contractedKm)} km ·{" "}
              {offer.serviceLevel === "full" ? `${offer.servicesCount} servisa` : "standardni servis"} ·{" "}
              {offer.packageId === "pro" ? "PRO" : "Essential"} · vrednost vozila{" "}
              {eur(offer.car.priceEur)}
              {offer.car.url && (
                <>
                  {" · "}
                  <a href={offer.car.url} target="_blank" rel="noopener noreferrer" className="text-link underline">
                    oglas
                  </a>
                </>
              )}
            </div>
          </div>
          <div className="rounded-box bg-panel px-4 py-3 text-right text-white">
            <div className="text-[10px] uppercase tracking-wide text-panel-text">Mesečna rata</div>
            <div className="text-2xl font-bold tabular-nums">{rate}</div>
            {extra.map((l) => (
              <div key={l.label} className="text-xs text-panel-text">
                {l.label}: {l.value} {l.suffix}
              </div>
            ))}
          </div>
        </div>

        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">
            Interna kalkulacija (ne štampa se)
          </summary>
          <table className="mt-2 w-full max-w-md">
            <tbody>
              {offer.costLines.map((line) => (
                <tr key={line.label} className="border-b border-line/70">
                  <td className="py-1 pr-2">
                    {line.label}
                    {line.note && <span className="text-xs text-ink-muted"> · {line.note}</span>}
                  </td>
                  <td className="py-1 text-right tabular-nums">{eur(line.monthlyEur)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="pt-1">Izračunata rata</td>
                <td className="pt-1 text-right tabular-nums">{eur(offer.calculatedMonthlyEur)}</td>
              </tr>
            </tbody>
          </table>
          {offer.rateOverridden && (
            <p className="mt-2 text-xs text-warn">Rata na ponudi je ručno zadata i razlikuje se od izračunate.</p>
          )}
        </details>
      </div>

      <div className="print-flow bg-surface p-3">
        <OfferDocument offer={offer} photo={photo} />
      </div>

      {printable && (
        <div className="no-print flex flex-wrap items-center justify-end gap-3 border-t border-line p-4">
          {state === "error" && <span className="text-sm text-danger">Preuzimanje nije uspelo. Pokušajte ponovo.</span>}
          {state === "save-error" && <span className="text-sm text-danger">Ponuda nije sačuvana. Pokušajte ponovo.</span>}
          {state === "no-photo" && (
            <span className="text-sm text-warn">Dokument nema fotografiju. Dodajte je dugmetom ili ručno u Wordu.</span>
          )}
          <input
            ref={photoRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => choosePhoto(e.target.files?.[0]).catch(() => setState("error"))}
          />
          <button
            onClick={() => photoRef.current?.click()}
            className="rounded-full border border-line bg-white px-5 py-2 text-sm font-semibold text-ink transition hover:border-ink/30 hover:bg-surface"
          >
            {photo || offer.car.imageUrl ? "Zameni fotografiju" : "Dodaj fotografiju"}
          </button>
          <button
            onClick={() => window.print()}
            className="rounded-full border border-line bg-white px-5 py-2 text-sm font-semibold text-ink transition hover:border-ink/30 hover:bg-surface"
          >
            Štampaj / PDF
          </button>
          {leadId && (
            <button
              disabled={state === "busy"}
              title="Čuva ponudu uz lead i otvara mejl sa linkom ka ponudi"
              onClick={async () => {
                setState("busy");
                try {
                  const res = await fetch(`/api/sales/leads/${leadId}/offers`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ offer, photo }),
                  });
                  if (!res.ok) throw new Error(`HTTP ${res.status}`);
                  const saved = (await res.json()) as { offer: { id: string } };
                  window.location.assign(`/sales?lead=${leadId}&offer=${saved.offer.id}`);
                } catch {
                  setState("save-error");
                }
              }}
              className="rounded-full bg-panel-2 px-5 py-2 text-sm font-semibold text-white transition hover:bg-panel disabled:opacity-50"
            >
              Sačuvaj i pošalji{leadName ? `: ${leadName}` : " leadu"}
            </button>
          )}
          <button
            disabled={state === "busy"}
            onClick={async () => {
              setState("busy");
              try {
                setState((await downloadDocx(offer, photo)) === "no-photo" ? "no-photo" : "idle");
              } catch {
                setState("error");
              }
            }}
            className="rounded-full bg-green px-5 py-2 text-sm font-semibold text-green-ink transition hover:bg-accent disabled:opacity-50"
          >
            {state === "busy" ? "Pripremam…" : "Preuzmi Word dokument"}
          </button>
        </div>
      )}
    </div>
  );
}
