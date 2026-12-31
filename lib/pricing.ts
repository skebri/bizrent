import {
  packageItems,
  packageName,
  PRODUCTS,
  termAllowed,
  type PackageId,
  type RentalType,
  type ServiceLevel,
} from "./catalog";
import type { CostItem, CostLine, Offer, OfferCar } from "./types";

/**
 * COST RATES. These are PLACEHOLDERS, loosely based on the assumptions of the
 * earlier BizRent subscription calculator and checked against two real offers
 * (Octavia subscription 615 € + PDV, Superb lease to own 760 € sa PDV-om),
 * until BizRent confirms the real formula. An employee can always set the
 * monthly rate by hand in the chat.
 */
export const PRICING = {
  vatRate: 0.2,
  /** Rental products: monthly cost of the vehicle (depreciation + financing) as a share of its price, by period in months. */
  vehicleMonthlyRateByTerm: [
    [6, 0.011],
    [12, 0.01],
    [24, 0.009],
    [36, 0.008],
    [48, 0.007],
  ] as [number, number][],
  /** Lease to Own: yearly interest on the outstanding amount. */
  leaseYearlyInterest: 0.07,
  insuranceYearlyRate: 0.03,
  proInsuranceFactor: 1.15,
  registrationYearlyEur: 350,
  servicePriceEur: 250,
  tiresSetEur: { essential: 800, pro: 1100 } as Record<PackageId, number>,
  tiresSetKm: 40_000,
  /** Seasonal storage of the second tyre set. */
  tireHotelYearlyEur: 120,
  brakeServiceEur: 300,
  brakeServiceKm: 60_000,
  detailingEur: 80,
  telematicsMonthlyEur: 15,
  /** PRO extras: roadside assistance, wider replacement-car cover, fleet assistance. */
  proExtrasMonthlyEur: 35,
  marginRate: 0.1,
  serviceIntervalKm: 15_000,
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (n: number) => n.toLocaleString("sr-RS");

function vehicleMonthlyRate(termMonths: number): number {
  const table = PRICING.vehicleMonthlyRateByTerm;
  if (termMonths <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [t0, r0] = table[i - 1];
    const [t1, r1] = table[i];
    if (termMonths <= t1) return r0 + ((termMonths - t0) / (t1 - t0)) * (r1 - r0);
  }
  return table[table.length - 1][1];
}

/** Services needed by the interval rule: every 15.000 km or once a year, whichever comes first. */
export function suggestedServices(termMonths: number, contractedKm: number): number {
  return Math.max(Math.floor(contractedKm / PRICING.serviceIntervalKm), Math.floor(termMonths / 12));
}

/** What a cost row adds to the monthly rate. */
export function monthlyOf(item: Pick<CostItem, "unitEur" | "qty" | "per">, termMonths: number): number {
  const amount = item.unitEur * item.qty;
  if (item.per === "month") return amount;
  if (item.per === "year") return amount / 12;
  return termMonths > 0 ? amount / termMonths : 0;
}

/** The monthly rate a set of cost rows gives, with the BizRent fee and, where the rate is quoted with it, PDV. */
export function rateFromItems(items: CostItem[], feePercent: number, termMonths: number, withVat: boolean): number {
  const costs = items.reduce((sum, item) => sum + monthlyOf(item, termMonths), 0);
  return Math.round(costs * (1 + feePercent / 100) * (withVat ? 1 + PRICING.vatRate : 1));
}

export interface ExternalCosts {
  /** Yearly kasko premium from an insurer's quote. */
  kaskoYearlyEur?: number;
  /** Monthly instalment from a finance house's quote. Replaces the vehicle cost lines. */
  financeMonthlyEur?: number;
  /** Yearly price of tyre storage and seasonal change from a tyre hotel's quote. */
  tireStorageYearlyEur?: number;
  /** Price of one set of tyres. */
  tireSetEur?: number;
  /** Price of one regular service. */
  servicePriceEur?: number;
  registrationYearlyEur?: number;
  /** Price of one brake service (pads and discs). */
  brakeServiceEur?: number;
  /** Price of one detailing. */
  detailingEur?: number;
  /** Monthly price of GPS tracking. */
  gpsMonthlyEur?: number;
  /** Any other monthly cost from an outside quote. Labels are generic and internal. */
  other?: { label: string; monthlyEur: number }[];
}

const QUOTED = "prema dostavljenoj ponudi";

export interface OfferInput {
  /** A fleet request: the same vehicle and terms, this many times. The rate stays per vehicle. */
  vehicleCount?: number;
  clientName: string;
  preparedBy: string;
  rentalType: RentalType;
  serviceLevel: ServiceLevel;
  packageId: PackageId;
  car: OfferCar;
  termMonths: number;
  contractedKm: number;
  servicesCount: number;
  downPaymentPercent?: number;
  buyoutPercent?: number;
  depositEur?: number;
  kaskoFixedEur?: number;
  kaskoPercent?: number;
  /** Brake services over the whole period. Default: one per 60.000 km. */
  brakeServicesCount?: number;
  /** Detailings over the whole period. Default: none. */
  detailingCount?: number;
  /** BizRent fee as a percentage on top of the costs. Default 10. */
  feePercent?: number;
  /** Figures taken from outside quotes (insurer, finance house, tyre hotel, service). They replace the placeholder rates. */
  external?: ExternalCosts;
  monthlyRateOverrideEur?: number;
  isDraft: boolean;
}

export function buildOffer(input: OfferInput): Offer {
  const product = PRODUCTS.find((p) => p.id === input.rentalType);
  if (!product) throw new Error(`Unknown rental type "${input.rentalType}".`);
  if (!termAllowed(product, input.termMonths)) {
    throw new Error(`${product.title} does not offer a ${input.termMonths} month period.`);
  }
  if (!product.serviceLevels.includes(input.serviceLevel)) {
    throw new Error(`${product.title} is only offered with full service.`);
  }
  const { car, termMonths, contractedKm, packageId: pkg } = input;
  const full = input.serviceLevel === "full";
  const servicesCount = full ? input.servicesCount : 0;
  const price = car.priceEur;
  const lease = product.id === "lease_to_own";

  const downPct = lease ? (input.downPaymentPercent ?? 20) : 0;
  const buyoutPct = lease ? (input.buyoutPercent ?? 20) : 0;
  if (lease && (downPct < 10 || downPct > 50)) throw new Error("Učešće must be between 10% and 50%.");
  if (lease && (buyoutPct < 10 || buyoutPct > 20)) throw new Error("Otkup must be between 10% and 20%.");
  const downEur = Math.round((price * downPct) / 100);
  const buyoutEur = Math.round((price * buyoutPct) / 100);

  const ext = input.external ?? {};
  const servicePrice = ext.servicePriceEur ?? PRICING.servicePriceEur;
  const tireSet = ext.tireSetEur ?? PRICING.tiresSetEur[pkg];

  const quoted = (given: unknown) => (given !== undefined ? QUOTED : undefined);
  const brakeCount = input.brakeServicesCount ?? Math.floor(contractedKm / PRICING.brakeServiceKm);
  const detailingCount = input.detailingCount ?? 0;
  const feePercent = input.feePercent ?? PRICING.marginRate * 100;

  // Every cost is a row the employee can change later in the offer editor.
  const items: (CostItem & { note?: string })[] = [];
  if (ext.financeMonthlyEur !== undefined) {
    items.push({ id: "finance", label: "Finansiranje vozila", unitEur: ext.financeMonthlyEur, qty: 1, per: "month", note: QUOTED });
  } else if (lease) {
    items.push({
      id: "vehicle",
      label: "Otplata vozila",
      unitEur: price - downEur - buyoutEur,
      qty: 1,
      per: "term",
      note: `vrednost ${num(price)} € − učešće ${num(downEur)} € − otkup ${num(buyoutEur)} €`,
    });
    items.push({
      id: "interest",
      label: "Kamata",
      unitEur: (((price - downEur + buyoutEur) / 2) * PRICING.leaseYearlyInterest) / 12,
      qty: 1,
      per: "month",
      note: `${Math.round(PRICING.leaseYearlyInterest * 100)}% godišnje na prosečan dug`,
    });
  } else {
    items.push({
      id: "vehicle",
      label: "Vozilo (amortizacija i finansiranje)",
      unitEur: price * vehicleMonthlyRate(termMonths),
      qty: 1,
      per: "month",
      note: `${(vehicleMonthlyRate(termMonths) * 100).toFixed(2)}% vrednosti vozila mesečno`,
    });
  }
  items.push({
    id: "kasko",
    label: "Kasko osiguranje",
    unitEur: ext.kaskoYearlyEur ?? price * PRICING.insuranceYearlyRate * (pkg === "pro" ? PRICING.proInsuranceFactor : 1),
    qty: 1,
    per: "year",
    note: quoted(ext.kaskoYearlyEur),
  });
  items.push({
    id: "registration",
    label: "Registracija",
    unitEur: ext.registrationYearlyEur ?? PRICING.registrationYearlyEur,
    qty: 1,
    per: "year",
    note: quoted(ext.registrationYearlyEur),
  });
  if (full) {
    items.push({ id: "service", label: "Redovni servis", unitEur: servicePrice, qty: servicesCount, per: "term", note: quoted(ext.servicePriceEur) });
    items.push({
      id: "brakes",
      label: "Servis kočnica",
      unitEur: ext.brakeServiceEur ?? PRICING.brakeServiceEur,
      qty: brakeCount,
      per: "term",
      note: quoted(ext.brakeServiceEur),
    });
    items.push({
      id: "tires",
      label: `Gume (${pkg === "pro" ? "premium" : "standard"}), set`,
      unitEur: tireSet,
      qty: round2(contractedKm / PRICING.tiresSetKm),
      per: "term",
      note: quoted(ext.tireSetEur),
    });
    items.push({
      id: "tireHotel",
      label: "Hotel za gume i sezonska zamena",
      unitEur: ext.tireStorageYearlyEur ?? PRICING.tireHotelYearlyEur,
      qty: 1,
      per: "year",
      note: quoted(ext.tireStorageYearlyEur),
    });
    items.push({
      id: "detailing",
      label: "Detailing",
      unitEur: ext.detailingEur ?? PRICING.detailingEur,
      qty: detailingCount,
      per: "term",
      note: quoted(ext.detailingEur),
    });
    items.push({
      id: "gps",
      label: "GPS praćenje",
      unitEur: ext.gpsMonthlyEur ?? PRICING.telematicsMonthlyEur,
      qty: 1,
      per: "month",
      note: quoted(ext.gpsMonthlyEur),
    });
    if (pkg === "pro") items.push({ id: "pro", label: "PRO usluge", unitEur: PRICING.proExtrasMonthlyEur, qty: 1, per: "month" });
  }
  (ext.other ?? []).forEach((line, i) =>
    items.push({ id: `other${i}`, label: line.label, unitEur: line.monthlyEur, qty: 1, per: "month", note: QUOTED }),
  );

  const costLines: CostLine[] = items.map((item) => ({
    label: item.per === "term" && item.id !== "vehicle" ? `${item.label} (${num(item.qty)} × ${num(round2(item.unitEur))} €)` : item.label,
    monthlyEur: monthlyOf(item, termMonths),
    note: item.note,
  }));
  const costs = costLines.reduce((sum, l) => sum + l.monthlyEur, 0);
  costLines.push({ label: `BizRent fee (${num(feePercent)}%)`, monthlyEur: (costs * feePercent) / 100 });
  let total = costs * (1 + feePercent / 100);
  // Business Rent is quoted with PDV; Lease to Own starts from the gross vehicle value.
  if (product.id === "business_rent") {
    costLines.push({ label: `PDV ${Math.round(PRICING.vatRate * 100)}%`, monthlyEur: total * PRICING.vatRate });
    total *= 1 + PRICING.vatRate;
  }
  for (const line of costLines) line.monthlyEur = round2(line.monthlyEur);
  const costItems: CostItem[] = items.map(({ id, label, unitEur, qty, per }) => ({ id, label, unitEur: round2(unitEur), qty, per }));

  const calculated = Math.round(total);
  const overridden = input.monthlyRateOverrideEur !== undefined;
  const monthlyRate = overridden ? Math.round(input.monthlyRateOverrideEur!) : calculated;
  const vatWord = product.rateSuffix;

  const summary: Offer["summary"] = [{ label: "Period najma", value: `${termMonths} meseci` }];
  if (!lease || full) summary.push({ label: "Ugovorena kilometraža", value: `${num(contractedKm)}km` });
  const vehicles = Math.max(1, Math.round(input.vehicleCount ?? 1));
  if (vehicles > 1) summary.push({ label: "Broj vozila", value: String(vehicles) });
  summary.push({ label: vehicles > 1 ? `Mesečna rata po vozilu ${termMonths}mes` : `Mesečna rata ${termMonths}mes`, value: `${num(monthlyRate)}€`, suffix: vatWord });
  if (vehicles > 1) summary.push({ label: `Ukupno mesečno za ${vehicles} vozila`, value: `${num(monthlyRate * vehicles)}€`, suffix: vatWord });
  if (lease) {
    summary.push({ label: "Učešće", value: `${downPct}% - ${num(downEur)}€` });
    summary.push({ label: "Otkup", value: `${buyoutPct}% - ${num(buyoutEur)}€` });
  } else {
    const deposit = input.depositEur ?? monthlyRate * (product.depositMonths ?? 0);
    summary.push({ label: "Garantni depozit", value: `${num(Math.round(deposit))}€`, suffix: vatWord });
  }

  const now = new Date();
  return {
    offerNumber: String(now.getTime()).slice(-9, -2),
    createdAt: now.toISOString(),
    preparedBy: input.preparedBy,
    clientName: input.clientName,
    rentalType: product.id,
    productTitle: product.title,
    serviceLevel: input.serviceLevel,
    packageId: pkg,
    packageName: packageName(input.serviceLevel, pkg),
    packageItems: packageItems(product.id, input.serviceLevel, pkg, {
      brand: car.brand,
      kaskoFixedEur: input.kaskoFixedEur,
      kaskoPercent: input.kaskoPercent,
    }),
    car,
    termMonths,
    contractedKm,
    servicesCount,
    summary,
    costLines,
    costItems,
    feePercent,
    calculatedMonthlyEur: calculated,
    monthlyRateEur: monthlyRate,
    rateSuffix: vatWord,
    rateOverridden: overridden,
    serviceIntervalKm: PRICING.serviceIntervalKm,
    isDraft: input.isDraft,
  };
}
