"use client";

import { useEffect, useRef, useState } from "react";
import { PRODUCTS } from "@/lib/catalog";
import { OFFER_FILE_MAX_BYTES, OFFER_FILE_TYPES, type LeadOffer } from "@/lib/sales/types";
import { monthlyOf, rateFromItems } from "@/lib/pricing";
import type { CostItem, Offer, OfferCar } from "@/lib/types";
import { OfferDocument, downloadDocx } from "../OfferCard";
import { ErrorNote, Field, SectionTitle, SelectField, TextField, api, eur, inputClass, primaryButton, secondaryButton } from "./ui";

const num = (n: number) => n.toLocaleString("sr-RS");
const toNumber = (v: string): number | null => {
  const t = v.trim().replace(/[^\d.,]/g, "");
  if (!t) return null;
  // "1.500" and "1.500,50" are thousands in Serbian notation; "0.23" and "12,5" are decimals.
  const plain = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  const n = Number(plain);
  return Number.isFinite(n) ? n : null;
};
const shown = (n: number | null | undefined) => (n == null || n === 0 ? "" : String(n));
const smallButton = "text-xs font-semibold text-link hover:underline disabled:opacity-50";

interface Calc {
  rentalType: Offer["rentalType"];
  productTitle: string;
  serviceLevel: Offer["serviceLevel"];
  packageId: Offer["packageId"];
  packageName: string;
  packageItems: Offer["packageItems"];
  summary: Offer["summary"];
  monthlyRateEur: number;
  rateSuffix: string;
  servicesCount: number;
  costItems: CostItem[];
  feePercent: number;
}

/** Keeps the "Ponuda" lines in step with the period, kilometres and rate typed in the form. */
function syncSummary(offer: Offer): Offer["summary"] {
  return offer.summary.map((line) => {
    if (line.label === "Period najma") return { ...line, value: `${offer.termMonths} meseci` };
    if (line.label === "Ugovorena kilometraža") return { ...line, value: offer.contractedKm ? `${num(offer.contractedKm)}km` : "" };
    if (line.label.startsWith("Mesečna rata")) {
      return {
        label: `Mesečna rata ${offer.termMonths}mes`,
        value: offer.monthlyRateEur ? `${num(offer.monthlyRateEur)}€` : "",
        suffix: offer.rateSuffix || undefined,
      };
    }
    return line;
  });
}

/** Write an offer by hand, change one the assistant made, or attach a ready-made file. */
export default function OfferEditor({
  offerId,
  embedded,
}: {
  offerId: string;
  /** Shown inside the chat: no navigation away, and sending opens the message panel there. */
  embedded?: { onSend?: () => void };
}) {
  const [meta, setMeta] = useState<LeadOffer | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [fileOnly, setFileOnly] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [loadError, setLoadError] = useState("");
  const [down, setDown] = useState("20");
  const [buyout, setBuyout] = useState("20");
  const [items, setItems] = useState<CostItem[]>([]);
  const [fee, setFee] = useState("10");
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    api<{ offer: LeadOffer; data: Offer; photo: string | null; internal: { costItems?: CostItem[]; feePercent?: number; carPriceEur?: number } | null }>(`/api/sales/offers/${offerId}`)
      .then((r) => {
        if (!live) return;
        setMeta(r.offer);
        setOffer(r.internal?.carPriceEur ? { ...r.data, car: { ...r.data.car, priceEur: r.internal.carPriceEur } } : r.data);
        setItems(r.internal?.costItems ?? []);
        if (r.internal?.feePercent != null) setFee(String(r.internal.feePercent));
        setPhoto(r.photo);
        setFileOnly(r.offer.fileOnly);
      })
      .catch((err) => live && setLoadError(err instanceof Error ? err.message : "Ponuda nije učitana."));
    return () => {
      live = false;
    };
  }, [offerId]);

  // Leaving with unsaved changes asks first. A ref, so that saving and then navigating in one step does not ask.
  const unsaved = useRef(false);
  useEffect(() => {
    unsaved.current = dirty;
  }, [dirty]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (unsaved.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  if (loadError) return <div className="p-6 text-sm text-danger">{loadError}</div>;
  if (!offer || !meta) return <div className="p-6 text-sm text-ink-muted">Učitavam ponudu…</div>;

  const change = (patch: Partial<Offer>, sync = false) => {
    setOffer((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      return sync ? { ...next, summary: syncSummary(next) } : next;
    });
    setDirty(true);
    setNote("");
  };
  const changeCar = (patch: Partial<OfferCar>) => change({ car: { ...offer.car, ...patch } });
  const product = PRODUCTS.find((p) => p.id === offer.rentalType) ?? PRODUCTS[0];
  const lease = offer.rentalType === "lease_to_own";

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    setError(null);
    setNote("");
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Greška. Pokušajte ponovo.");
    } finally {
      setBusy("");
    }
  }

  async function save(): Promise<void> {
    const r = await api<{ offer: LeadOffer }>(`/api/sales/offers/${offerId}`, "PUT", {
      data: offer,
      internal: { costItems: items, feePercent: toNumber(fee) ?? 0, car: { priceEur: offer!.car.priceEur } },
      fileOnly,
      ...(photoChanged ? { photo } : {}),
    });
    setMeta(r.offer);
    setFileOnly(r.offer.fileOnly);
    setPhotoChanged(false);
    setDirty(false);
    unsaved.current = false;
    setNote("Sačuvano.");
  }

  async function calculate() {
    const r = await api<Calc>("/api/sales/offers/calc", "POST", {
      rentalType: offer!.rentalType,
      serviceLevel: offer!.serviceLevel,
      packageId: offer!.packageId,
      termMonths: offer!.termMonths,
      contractedKm: offer!.contractedKm,
      servicesCount: offer!.servicesCount,
      carPriceEur: offer!.car.priceEur,
      brand: offer!.car.brand,
      feePercent: toNumber(fee),
      ...(lease ? { downPaymentPercent: toNumber(down), buyoutPercent: toNumber(buyout) } : {}),
    });
    const { costItems, feePercent, ...fields } = r;
    change(fields);
    setItems(costItems);
    setFee(String(feePercent));
    setNote("Stavke, paket i rata su popunjeni po cenovniku. Možete ih dalje menjati.");
  }

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    setPhoto(canvas.toDataURL("image/jpeg", 0.88));
    setPhotoChanged(true);
    setDirty(true);
  }

  async function attach(file: File | undefined) {
    if (!file) return;
    if (!OFFER_FILE_TYPES[file.name.split(".").pop()?.toLowerCase() ?? ""]) throw new Error("Fajl može biti PDF, Word, Excel, JPG ili PNG.");
    if (file.size > OFFER_FILE_MAX_BYTES) throw new Error("Fajl je veći od 4 MB.");
    const res = await fetch(`/api/sales/offers/${offerId}/file`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error ?? "Fajl nije sačuvan.");
    setMeta(data.offer);
    setNote("Fajl je priložen.");
  }

  const calcRate = rateFromItems(items, toNumber(fee) ?? 0, offer.termMonths, offer.rentalType === "business_rent");
  const link = `${typeof window === "undefined" ? "" : window.location.origin}/o/${meta.token}`;
  const sent = Boolean(meta.sentAt);

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="w-full shrink-0 overflow-y-auto border-r border-line bg-white p-4 lg:w-[460px]">
        {!embedded && (
          <a className="text-xs font-semibold text-ink-muted hover:underline" href={meta.leadId ? `/sales?lead=${meta.leadId}` : "/sales?tab=offers"}>
            ← Nazad na {meta.leadId ? `leada ${meta.leadName}`.trim() : "ponude"}
          </a>
        )}
        <h1 className="mt-1 text-lg font-bold">Ponuda {offer.offerNumber}</h1>
        {sent && (
          <p className="mt-1 rounded-tile bg-warn-soft px-3 py-2 text-xs text-warn">
            Ova ponuda je već poslata. Klijent na istom linku vidi verziju koju sačuvate.
          </p>
        )}

        <SectionTitle>Osnovno</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Klijent" value={offer.clientName} onChange={(v) => change({ clientName: v })} wide />
          <SelectField
            label="Tip najma"
            value={offer.rentalType}
            options={PRODUCTS.map((p) => ({ id: p.id, label: p.title }))}
            onChange={(id) => {
              const p = PRODUCTS.find((x) => x.id === id)!;
              change({ rentalType: p.id, productTitle: p.title, rateSuffix: p.rateSuffix, serviceLevel: p.serviceLevels.includes(offer.serviceLevel) ? offer.serviceLevel : "full" }, true);
            }}
          />
          <TextField label="Naslov na ponudi" value={offer.productTitle} onChange={(v) => change({ productTitle: v })} />
          <TextField label="Broj ponude" value={offer.offerNumber} onChange={(v) => change({ offerNumber: v })} />
        </div>

        <SectionTitle>Vozilo</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Marka" value={offer.car.brand} onChange={(v) => changeCar({ brand: v })} />
          <TextField label="Model" value={offer.car.model} onChange={(v) => changeCar({ model: v })} />
          <TextField label="Godina proizvodnje" value={shown(offer.car.year)} onChange={(v) => changeCar({ year: toNumber(v) })} />
          <TextField label="Kilometraža (km)" value={offer.car.mileageKm == null ? "" : String(offer.car.mileageKm)} onChange={(v) => changeCar({ mileageKm: toNumber(v) })} />
          <TextField label="Zapremina motora (ccm)" value={shown(offer.car.engineCcm)} onChange={(v) => changeCar({ engineCcm: toNumber(v) })} />
          <TextField label="Snaga (kW)" value={shown(offer.car.powerKw)} onChange={(v) => changeCar({ powerKw: toNumber(v) })} />
          <TextField label="Gorivo" value={offer.car.fuel ?? ""} onChange={(v) => changeCar({ fuel: v || null })} />
          <TextField label="Menjač" value={offer.car.gearbox ?? ""} onChange={(v) => changeCar({ gearbox: v || null })} />
          <TextField label="Boja" value={offer.car.color ?? ""} onChange={(v) => changeCar({ color: v || null })} />
          <TextField label="Broj sedišta" value={shown(offer.car.seats)} onChange={(v) => changeCar({ seats: toNumber(v) })} />
          <Field label="Oprema, jedna stavka po redu" wide>
            <textarea
              className={inputClass}
              rows={4}
              value={offer.car.equipment.join("\n")}
              onChange={(e) => changeCar({ equipment: e.target.value.split("\n") })}
              onBlur={() => changeCar({ equipment: offer.car.equipment.map((x) => x.trim()).filter(Boolean) })}
            />
          </Field>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => run("photo", () => choosePhoto(e.target.files?.[0]))} />
          <button className={smallButton} onClick={() => photoRef.current?.click()}>
            {photo || offer.car.imageUrl ? "Zameni fotografiju" : "Dodaj fotografiju"}
          </button>
          {photo && (
            <button className={smallButton} onClick={() => { setPhoto(null); setPhotoChanged(true); setDirty(true); }}>
              Ukloni fotografiju
            </button>
          )}
        </div>

        <SectionTitle>Uslovi i cena</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Period najma (meseci)" value={shown(offer.termMonths)} onChange={(v) => change({ termMonths: toNumber(v) ?? 0 }, true)} />
          <TextField label="Ugovorena kilometraža (ukupno)" value={shown(offer.contractedKm)} onChange={(v) => change({ contractedKm: toNumber(v) ?? 0 }, true)} />
          <TextField label="Mesečna rata (€)" value={shown(offer.monthlyRateEur)} onChange={(v) => change({ monthlyRateEur: toNumber(v) ?? 0 }, true)} />
          <SelectField
            label="Rata je iskazana"
            value={offer.rateSuffix}
            options={[
              { id: "+ PDV", label: "+ PDV" },
              { id: "sa PDV-om", label: "sa PDV-om" },
            ]}
            onChange={(v) => change({ rateSuffix: v }, true)}
          />
        </div>
        <details className="mt-3 rounded-tile border border-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">Izračunaj po cenovniku</summary>
          <p className="mt-2 text-xs text-ink-muted">
            Popunjava stavke ponude, tekst paketa i ratu prema periodu i kilometraži iznad. Zamenjuje ono što je tu upisano.
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <TextField label="Vrednost vozila (€), interno" value={shown(offer.car.priceEur)} onChange={(v) => changeCar({ priceEur: toNumber(v) ?? 0 })} />
            <SelectField
              label="Paket"
              value={offer.packageId}
              options={[
                { id: "essential", label: "Essential" },
                { id: "pro", label: "PRO" },
              ]}
              onChange={(v) => change({ packageId: v })}
            />
            {product.serviceLevels.length > 1 && (
              <SelectField
                label="Servis"
                value={offer.serviceLevel}
                options={[
                  { id: "full", label: "Pun servis" },
                  { id: "standard", label: "Standardni servis" },
                ]}
                onChange={(v) => change({ serviceLevel: v })}
              />
            )}
            <TextField label="Broj servisa" value={String(offer.servicesCount)} onChange={(v) => change({ servicesCount: toNumber(v) ?? 0 })} />
            {lease && <TextField label="Učešće (%)" value={down} onChange={setDown} />}
            {lease && <TextField label="Otkup (%)" value={buyout} onChange={setBuyout} />}
          </div>
          <button className={`${secondaryButton} mt-3`} disabled={Boolean(busy)} onClick={() => run("calc", calculate)}>
            {busy === "calc" ? "Računam…" : "Izračunaj"}
          </button>
        </details>

        <SectionTitle>Interna kalkulacija</SectionTitle>
        <p className="text-xs text-ink-muted">
          Sve stavke troška, svaka sa cenom i količinom. Klijent ovo ne vidi. „Izračunaj po cenovniku“ iznad popunjava redove, a ovde ih menjate.
        </p>
        <div className="mt-2 space-y-2">
          {items.map((item, i) => {
            const setItem = (patch: Partial<CostItem>) => {
              setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              setDirty(true);
            };
            return (
              <div key={i} className="rounded-tile border border-line p-2">
                <div className="flex gap-2">
                  <input className={`${inputClass} font-semibold`} aria-label="Stavka troška" placeholder="Stavka" value={item.label} onChange={(e) => setItem({ label: e.target.value })} />
                  <button className="px-1 text-ink-muted hover:text-danger" aria-label="Obriši trošak" onClick={() => { setItems(items.filter((_, j) => j !== i)); setDirty(true); }}>
                    ✕
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <input className={`${inputClass} max-w-20`} aria-label="Cena" inputMode="decimal" defaultValue={item.unitEur || ""} key={`u${i}-${item.unitEur}`} onBlur={(e) => setItem({ unitEur: toNumber(e.target.value) ?? 0 })} />
                  <span className="shrink-0 whitespace-nowrap text-ink-muted">€ ×</span>
                  <input className={`${inputClass} max-w-16`} aria-label="Količina" inputMode="decimal" defaultValue={item.qty} key={`q${i}-${item.qty}`} onBlur={(e) => setItem({ qty: toNumber(e.target.value) ?? 0 })} />
                  <select className={`${inputClass} min-w-36 flex-1`} aria-label="Obračun" value={item.per} onChange={(e) => setItem({ per: e.target.value as CostItem["per"] })}>
                    <option value="month">mesečno</option>
                    <option value="year">godišnje</option>
                    <option value="term">za ceo period</option>
                  </select>
                  <span className="ml-auto shrink-0 text-right tabular-nums text-ink" title="Mesečno">{eur(Math.round(monthlyOf(item, offer.termMonths) * 100) / 100)}</span>
                </div>
              </div>
            );
          })}
          <button className={smallButton} onClick={() => { setItems([...items, { id: `row${Date.now()}`, label: "", unitEur: 0, qty: 1, per: "month" }]); setDirty(true); }}>
            + Dodaj trošak
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-32">
            <TextField label="BizRent fee (%)" value={fee} onChange={(v) => { setFee(v); setDirty(true); }} />
          </div>
          {items.length > 0 && (
            <>
              <div className="pb-2 text-sm">
                Rata iz kalkulacije: <b>{eur(calcRate)}</b> {offer.rateSuffix}
              </div>
              <button className={`${secondaryButton} mb-0.5`} disabled={calcRate === offer.monthlyRateEur} onClick={() => change({ monthlyRateEur: calcRate }, true)}>
                Postavi kao ratu
              </button>
            </>
          )}
        </div>

        <SectionTitle>Stavke ponude</SectionTitle>
        <div className="space-y-2">
          {offer.summary.map((line, i) => {
            const set = (patch: Partial<Offer["summary"][number]>) =>
              change({ summary: offer.summary.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
            return (
              <div key={i} className="flex gap-2">
                <input className={inputClass} aria-label="Naziv stavke" placeholder="Naziv" value={line.label} onChange={(e) => set({ label: e.target.value })} />
                <input className={inputClass} aria-label="Vrednost" placeholder="Vrednost" value={line.value} onChange={(e) => set({ value: e.target.value })} />
                <input className={`${inputClass} max-w-24`} aria-label="Dodatak" placeholder="+ PDV" value={line.suffix ?? ""} onChange={(e) => set({ suffix: e.target.value || undefined })} />
                <button className="px-1 text-ink-muted hover:text-danger" aria-label="Obriši stavku" onClick={() => change({ summary: offer.summary.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </div>
            );
          })}
          <button className={smallButton} onClick={() => change({ summary: [...offer.summary, { label: "", value: "" }] })}>
            + Dodaj stavku
          </button>
        </div>

        <SectionTitle>Paket usluga</SectionTitle>
        <TextField label="Naziv paketa" value={offer.packageName} onChange={(v) => change({ packageName: v })} />
        <div className="mt-2 space-y-3">
          {offer.packageItems.map((item, i) => {
            const set = (patch: Partial<Offer["packageItems"][number]>) =>
              change({ packageItems: offer.packageItems.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={i} className="rounded-tile border border-line p-2">
                <div className="flex gap-2">
                  <input className={`${inputClass} font-semibold`} aria-label="Naslov usluge" placeholder="Naslov" value={item.title} onChange={(e) => set({ title: e.target.value })} />
                  <button className="px-1 text-ink-muted hover:text-danger" aria-label="Obriši uslugu" onClick={() => change({ packageItems: offer.packageItems.filter((_, j) => j !== i) })}>
                    ✕
                  </button>
                </div>
                <textarea className={`${inputClass} mt-2`} aria-label="Opis usluge" rows={3} value={item.text} onChange={(e) => set({ text: e.target.value })} />
              </div>
            );
          })}
          <button className={smallButton} onClick={() => change({ packageItems: [...offer.packageItems, { title: "", text: "" }] })}>
            + Dodaj uslugu
          </button>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={offer.serviceLevel === "full"} onChange={(e) => change({ serviceLevel: e.target.checked ? "full" : "standard" })} />
          Prikaži pasus „Održavanje i servis“ na prvoj strani
        </label>

        <SectionTitle>Gotov fajl</SectionTitle>
        <p className="text-xs text-ink-muted">
          Ako ponudu već imate kao PDF, Word ili Excel, priložite je ovde (do 4 MB). Klijent je preuzima sa istog linka.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx,.xlsx,.jpg,.jpeg,.png"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void run("file", () => attach(file));
          }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          {meta.fileName && (
            <a className="font-semibold text-ink hover:underline" href={`/api/sales/offers/${offerId}/file`}>
              📎 {meta.fileName}
            </a>
          )}
          <button className={smallButton} disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
            {busy === "file" ? "Šaljem fajl…" : meta.fileName ? "Zameni fajl" : "Priloži fajl"}
          </button>
          {meta.fileName && (
            <button
              className={smallButton}
              disabled={Boolean(busy)}
              onClick={() =>
                run("file", async () => {
                  const r = await api<{ offer: LeadOffer }>(`/api/sales/offers/${offerId}/file`, "DELETE");
                  setMeta(r.offer);
                  setFileOnly(false);
                })
              }
            >
              Ukloni fajl
            </button>
          )}
        </div>
        {meta.fileName && (
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={fileOnly} onChange={(e) => { setFileOnly(e.target.checked); setDirty(true); }} />
            Klijent vidi samo ovaj fajl, bez stranice ponude
          </label>
        )}

        <div className="sticky bottom-0 -mx-4 mt-6 border-t border-line bg-white px-4 py-3">
          <ErrorNote text={error} />
          {note && <div className="mb-2 text-sm font-semibold text-green-ink">{note}</div>}
          <div className="flex flex-wrap items-center gap-2">
            <button className={primaryButton} disabled={Boolean(busy) || !dirty} onClick={() => run("save", save)}>
              {busy === "save" ? "Čuvam…" : dirty ? "Sačuvaj" : "Sačuvano"}
            </button>
            {meta.leadId && (!embedded || embedded.onSend) && (
              <button
                className={secondaryButton}
                disabled={Boolean(busy)}
                title="Čuva ponudu i otvara mejl leadu sa linkom ka ponudi"
                onClick={() =>
                  run("send", async () => {
                    if (dirty) await save();
                    if (embedded?.onSend) embedded.onSend();
                    else window.location.assign(`/sales?lead=${meta.leadId}&offer=${offerId}`);
                  })
                }
              >
                Sačuvaj i pošalji
              </button>
            )}
            <a className={smallButton} href={`/o/${meta.token}`} target="_blank" rel="noopener noreferrer">
              Otvori kao klijent
            </a>
            <button className={smallButton} onClick={() => navigator.clipboard.writeText(link).then(() => setNote("Link je kopiran."))}>
              Kopiraj link
            </button>
            <button className={smallButton} disabled={Boolean(busy)} onClick={() => run("docx", async () => void (await downloadDocx(offer, photo)))}>
              Preuzmi Word
            </button>
          </div>
        </div>
      </div>

      <div className="min-h-[60vh] flex-1 overflow-auto bg-surface p-4">
        {fileOnly && meta.fileName ? (
          <div className="mx-auto mt-10 max-w-md rounded-box border border-line bg-white p-6 text-center text-sm text-ink-muted">
            Klijent na linku vidi samo fajl <b>{meta.fileName}</b>.
          </div>
        ) : (
          <div style={{ zoom: 0.7 }}>
            <OfferDocument offer={offer} photo={photo} />
          </div>
        )}
      </div>
    </div>
  );
}
