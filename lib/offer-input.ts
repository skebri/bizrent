import { safeSiteUrl } from "./tools";
import type { CostItem, Offer } from "./types";

const str = (v: unknown, max = 300): string => (typeof v === "string" ? v.slice(0, max) : "");
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The offer comes back from the browser, so keep only the fields the document needs, with bounded sizes. */
export function sanitizeOffer(input: Offer & { photoBase64?: unknown }): Offer {
  const { photoBase64: _photo, ...raw } = input;
  void _photo;
  const car = raw.car ?? ({} as Offer["car"]);
  return {
    ...raw,
    offerNumber: str(raw.offerNumber, 20),
    clientName: str(raw.clientName, 200),
    productTitle: str(raw.productTitle, 60),
    packageName: str(raw.packageName, 120),
    serviceLevel: raw.serviceLevel === "standard" ? "standard" : "full",
    serviceIntervalKm: numOrNull(raw.serviceIntervalKm) ?? 15000,
    summary: (Array.isArray(raw.summary) ? raw.summary : []).slice(0, 12).map((l) => ({
      label: str(l?.label, 80),
      value: str(l?.value, 80),
      suffix: l?.suffix ? str(l.suffix, 40) : undefined,
    })),
    packageItems: (Array.isArray(raw.packageItems) ? raw.packageItems : []).slice(0, 20).map((i) => ({
      title: str(i?.title, 120),
      text: str(i?.text, 1000),
    })),
    car: {
      brand: str(car.brand, 60),
      model: str(car.model, 120),
      engineCcm: numOrNull(car.engineCcm),
      powerKw: numOrNull(car.powerKw),
      fuel: str(car.fuel, 60) || null,
      gearbox: str(car.gearbox, 60) || null,
      year: numOrNull(car.year),
      color: str(car.color, 60) || null,
      seats: numOrNull(car.seats),
      mileageKm: numOrNull(car.mileageKm),
      priceEur: numOrNull(car.priceEur) ?? 0,
      url: safeSiteUrl(car.url),
      imageUrl: safeSiteUrl(car.imageUrl),
      equipment: (Array.isArray(car.equipment) ? car.equipment : []).slice(0, 150).map((e) => str(e, 200)).filter(Boolean),
    },
  };
}

const RENTAL_TYPE_IDS = ["car_subscription", "lease_to_own", "business_rent"];
const int = (v: unknown, max: number): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), max) : 0;
};

/**
 * An offer as stored for the client: bounded text, sane numbers, and nothing internal.
 * Used for offers saved from the assistant and for offers typed or changed in the editor.
 */
export function clientOffer(input: Offer): Offer {
  const clean = sanitizeOffer(input);
  const rate = typeof clean.monthlyRateEur === "number" && Number.isFinite(clean.monthlyRateEur) && clean.monthlyRateEur >= 0 ? clean.monthlyRateEur : 0;
  return {
    ...clean,
    createdAt: str(clean.createdAt, 40) || new Date().toISOString(),
    preparedBy: str(clean.preparedBy, 120),
    rentalType: RENTAL_TYPE_IDS.includes(clean.rentalType) ? clean.rentalType : "car_subscription",
    packageId: clean.packageId === "pro" ? "pro" : "essential",
    termMonths: int(clean.termMonths, 120),
    contractedKm: int(clean.contractedKm, 2_000_000),
    servicesCount: int(clean.servicesCount, 60),
    monthlyRateEur: Math.min(rate, 1_000_000),
    rateSuffix: str(clean.rateSuffix, 40),
    costLines: [],
    costItems: undefined,
    feePercent: undefined,
    calculatedMonthlyEur: rate,
    rateOverridden: false,
    isDraft: false,
  };
}

export interface OfferInternal {
  costItems: CostItem[];
  feePercent: number;
  carPriceEur: number;
}

/** The internal calculation kept beside an offer: bounded rows, never shown to the client. */
export function offerInternal(input: { costItems?: unknown; feePercent?: unknown; car?: { priceEur?: unknown } } | null | undefined): OfferInternal | null {
  if (!input || !Array.isArray(input.costItems)) return null;
  const amount = (v: unknown, max: number) => {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0;
  };
  return {
    costItems: input.costItems.slice(0, 40).map((raw, i) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      return {
        id: str(item.id, 40) || `row${i}`,
        label: str(item.label, 120),
        unitEur: amount(item.unitEur, 5_000_000),
        qty: amount(item.qty, 10_000),
        per: item.per === "year" ? "year" : item.per === "term" ? "term" : "month",
      };
    }),
    feePercent: amount(input.feePercent ?? 10, 100),
    carPriceEur: amount(input.car?.priceEur, 5_000_000),
  };
}
