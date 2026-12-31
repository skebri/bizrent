"use client";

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
function OfferDocument({ offer }: { offer: Offer }) {
  const { car } = offer;
  const page =
    "offer-page relative mx-auto w-full max-w-[210mm] overflow-hidden bg-white pl-[18mm] pr-[14mm] py-[12mm] text-[15px] leading-snug text-black";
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

        <h1 className="mt-10 text-center text-2xl font-bold">Car Subscription (Offer {offer.offerNumber})</h1>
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
          {car.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={car.imageUrl} alt="" referrerPolicy="no-referrer" className="max-h-full max-w-full rounded object-contain" />
          )}
        </div>

        <h2 className="text-lg font-bold text-[#4a86c8]">Održavanje i servis:</h2>
        <p className="text-justify font-bold">
          Servisni interval je na svakih {num(offer.serviceIntervalKm)}km ili najkasnije godinu dana, u zavisnosti od
          toga šta pre nastupi. Sve dodatne informacije koje klijent želi da zna može pročitati u servisnoj knjižici i
          uputstvu za korišćenje vozila koje se daje uz svaki auto ili kontaktirati{" "}
          <i className="text-[#4a86c8]">Mobility Manager-a</i>.
        </p>
      </section>

      <section className={page + " offer-page-break"}>
        {band}
        <h2 className="text-lg font-bold text-[#4a86c8]">Ponuda:</h2>
        <ul className="ml-6 mt-1 space-y-0.5 text-[17px]">
          <li>
            ➢ Period najma: <b>{offer.termMonths} meseci</b>
          </li>
          <li>
            ➢ Ugovorena kilometraža: <b>{num(offer.contractedKm)}km</b>
          </li>
          <li>
            ➢ Mesečna rata {offer.termMonths}mes: <b>{num(offer.monthlyRateEur)}€</b> + PDV
          </li>
          <li>
            ➢ Garantni depozit: <b>{num(offer.depositEur)}€</b> + PDV
          </li>
        </ul>

        <h3 className="mt-8 text-center text-lg font-bold text-[#4a86c8]">{offer.packageName}</h3>
        <ul className="mt-5 space-y-4">
          {offer.packageItems.map((item) => (
            <li key={item.title} className="flex gap-3">
              <span>•</span>
              <div>
                <div className="font-bold">{item.title}</div>
                <div className="whitespace-pre-line">{item.text}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function OfferCard({ offer, printable }: { offer: Offer; printable: boolean }) {
  return (
    <div className={"rounded-2xl border border-slate-200 bg-white shadow-sm " + (printable ? "print-flow" : "no-print")}>
      <div className="no-print border-b border-slate-200 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {offer.isDraft ? "Nacrt ponude" : "Ponuda"} {offer.offerNumber}
              {offer.clientName ? ` · ${offer.clientName}` : ""}
            </div>
            <div className="mt-1 text-lg font-bold">
              {offer.car.brand} {offer.car.model}
            </div>
            <div className="text-sm text-slate-600">
              {offer.termMonths} meseci · {num(offer.contractedKm)} km · {offer.servicesCount} servisa · vrednost vozila{" "}
              {eur(offer.car.priceEur)}
              {offer.car.url && (
                <>
                  {" · "}
                  <a href={offer.car.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
                    oglas
                  </a>
                </>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900 px-4 py-3 text-right text-white">
            <div className="text-[10px] uppercase tracking-wide text-slate-300">Mesečna rata</div>
            <div className="text-2xl font-bold tabular-nums">{num(offer.monthlyRateEur)} € + PDV</div>
            <div className="text-xs text-slate-300">Depozit {num(offer.depositEur)} € + PDV</div>
          </div>
        </div>

        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-slate-700">
            Interna kalkulacija (ne štampa se)
          </summary>
          <table className="mt-2 w-full max-w-md">
            <tbody>
              {offer.costLines.map((line) => (
                <tr key={line.label} className="border-b border-slate-100">
                  <td className="py-1 pr-2">
                    {line.label}
                    {line.note && <span className="text-xs text-slate-500"> · {line.note}</span>}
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
            <p className="mt-2 text-xs text-amber-700">Rata na ponudi je ručno zadata i razlikuje se od izračunate.</p>
          )}
        </details>
      </div>

      <div className="print-flow bg-slate-100 p-3">
        <OfferDocument offer={offer} />
      </div>

      {printable && (
        <div className="no-print flex justify-end border-t border-slate-200 p-4">
          <button
            onClick={() => window.print()}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Štampaj / sačuvaj PDF
          </button>
        </div>
      )}
    </div>
  );
}
