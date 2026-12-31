import {
  packageItems,
  packageName,
  PRODUCTS,
  termAllowed,
  type PackageId,
  type RentalType,
  type ServiceLevel,
} from "./catalog";
import type { CostLine, Offer, OfferCar } from "./types";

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
  /** Any other monthly cost from an outside quote. Labels are generic and internal. */
  other?: { label: string; monthlyEur: number }[];
}

const QUOTED = "prema dostavljenoj ponudi";

export interface OfferInput {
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

  const costLines: CostLine[] = [];
  if (ext.financeMonthlyEur !== undefined) {
    costLines.push({ label: "Finansiranje vozila", monthlyEur: ext.financeMonthlyEur, note: QUOTED });
  } else if (lease) {
    costLines.push({
      label: "Otplata vozila",
      monthlyEur: (price - downEur - buyoutEur) / termMonths,
      note: `vrednost ${num(price)} € − učešće ${num(downEur)} € − otkup ${num(buyoutEur)} €`,
    });
    costLines.push({
      label: "Kamata",
      monthlyEur: (((price - downEur + buyoutEur) / 2) * PRICING.leaseYearlyInterest) / 12,
      note: `${Math.round(PRICING.leaseYearlyInterest * 100)}% godišnje na prosečan dug`,
    });
  } else {
    costLines.push({
      label: "Vozilo (amortizacija i finansiranje)",
      monthlyEur: price * vehicleMonthlyRate(termMonths),
      note: `${(vehicleMonthlyRate(termMonths) * 100).toFixed(2)}% vrednosti vozila mesečno`,
    });
  }
  costLines.push(
    ext.kaskoYearlyEur !== undefined
      ? { label: "Kasko osiguranje", monthlyEur: ext.kaskoYearlyEur / 12, note: QUOTED }
      : {
          label: "Kasko osiguranje",
          monthlyEur: ((price * PRICING.insuranceYearlyRate) / 12) * (pkg === "pro" ? PRICING.proInsuranceFactor : 1),
        },
  );
  costLines.push({
    label: "Registracija",
    monthlyEur: (ext.registrationYearlyEur ?? PRICING.registrationYearlyEur) / 12,
    note: ext.registrationYearlyEur !== undefined ? QUOTED : undefined,
  });
  if (full) {
    costLines.push({
      label: `Servisi (${servicesCount} × ${num(servicePrice)} €)`,
      monthlyEur: (servicesCount * servicePrice) / termMonths,
      note: ext.servicePriceEur !== undefined ? QUOTED : undefined,
    });
    costLines.push({
      label: `Gume (${pkg === "pro" ? "premium" : "standard"})`,
      monthlyEur: ((contractedKm / PRICING.tiresSetKm) * tireSet) / termMonths,
      note: ext.tireSetEur !== undefined ? QUOTED : undefined,
    });
    if (ext.tireStorageYearlyEur !== undefined) {
      costLines.push({ label: "Zamena i skladište guma", monthlyEur: ext.tireStorageYearlyEur / 12, note: QUOTED });
    }
    costLines.push({ label: "Telematika", monthlyEur: PRICING.telematicsMonthlyEur });
    if (pkg === "pro") costLines.push({ label: "PRO usluge", monthlyEur: PRICING.proExtrasMonthlyEur });
  }
  for (const line of ext.other ?? []) costLines.push({ label: line.label, monthlyEur: line.monthlyEur, note: QUOTED });
  const costs = costLines.reduce((sum, l) => sum + l.monthlyEur, 0);
  costLines.push({ label: `BizRent marža (${Math.round(PRICING.marginRate * 100)}%)`, monthlyEur: costs * PRICING.marginRate });
  let total = costs * (1 + PRICING.marginRate);
  // Business Rent is quoted with PDV; Lease to Own starts from the gross vehicle value.
  if (product.id === "business_rent") {
    costLines.push({ label: `PDV ${Math.round(PRICING.vatRate * 100)}%`, monthlyEur: total * PRICING.vatRate });
    total *= 1 + PRICING.vatRate;
  }
  for (const line of costLines) line.monthlyEur = round2(line.monthlyEur);

  const calculated = Math.round(total);
  const overridden = input.monthlyRateOverrideEur !== undefined;
  const monthlyRate = overridden ? Math.round(input.monthlyRateOverrideEur!) : calculated;
  const vatWord = product.rateSuffix;

  const summary: Offer["summary"] = [{ label: "Period najma", value: `${termMonths} meseci` }];
  if (!lease || full) summary.push({ label: "Ugovorena kilometraža", value: `${num(contractedKm)}km` });
  summary.push({ label: `Mesečna rata ${termMonths}mes`, value: `${num(monthlyRate)}€`, suffix: vatWord });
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
    calculatedMonthlyEur: calculated,
    monthlyRateEur: monthlyRate,
    rateSuffix: vatWord,
    rateOverridden: overridden,
    serviceIntervalKm: PRICING.serviceIntervalKm,
    isDraft: input.isDraft,
  };
}
