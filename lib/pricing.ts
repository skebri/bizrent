import type { CostLine, Offer, OfferCar } from "./types";

/**
 * ALL BUSINESS NUMBERS LIVE IN THIS FILE.
 *
 * The package text is taken from BizRent's offer template. The cost rates
 * below are PLACEHOLDERS, loosely based on the assumptions of the earlier
 * BizRent subscription calculator, until BizRent confirms the real formula.
 * An employee can always override the calculated monthly rate in the chat.
 */
export const PRICING = {
  /** Monthly cost of the vehicle itself (depreciation + financing) as a share of its price. PLACEHOLDER */
  vehicleMonthlyRate: 0.011,
  insuranceYearlyRate: 0.03, // kasko, share of car price per year
  registrationYearlyEur: 350, // PLACEHOLDER
  servicePriceEur: 250, // PLACEHOLDER: average cost of one regular service
  tiresSetEur: 800,
  tiresSetKm: 40_000,
  telematicsMonthlyEur: 15,
  marginRate: 0.1, // PLACEHOLDER: BizRent margin on top of costs
  serviceIntervalKm: 15_000,
  /** Deposit as a number of monthly rates. */
  depositMonths: 1,
};

export const TERMS = [6, 12, 24, 36, 48];

export interface ServicePackage {
  id: string;
  name: string;
  /** Multiplies the calculated rate. 1 = no change. */
  rateFactor: number;
  items: (car: OfferCar) => { title: string; text: string }[];
}

/** Only ESSENTIAL is confirmed (from the offer template). Add further packages here. */
export const PACKAGES: ServicePackage[] = [
  {
    id: "essential",
    name: "FULL SERVICE – ESSENTIAL PACKAGE",
    rateFactor: 1,
    items: (car) => [
      {
        title: "REGISTRACIJA VOZILA",
        text: "Usluga registracije vozila\n(Kompletna organizacija i trošak registracije uključeni su u cenu)",
      },
      {
        title: "ZAMENA I SKLADIŠTE PNEUMATIKA",
        text: "Sezonska zamena zimskih i letnjih pneumatika, bez dodatnih troškova",
      },
      {
        title: "PNEUMATIK PAKET - ESSENTIAL",
        text: "1x set letnjih pneumatika\n1x set zimskih pneumatika",
      },
      {
        title: "KASKO OSIGURANJE",
        text: "Apsolutno učešće u šteti 200€ (fiksno do iznosa štete 2.000€)\nRelativno učešće u šteti 10% (procentualno iznosu štete preko 2.000€)",
      },
      {
        title: "ODRŽAVANJE VOZILA",
        text: `Sva redovna održavanja i servisne intervencije vrše se u ${car.brand} ovlašćenom servisu, u skladu sa fabričkom specifikacijom proizvođača.`,
      },
      {
        title: "MOBILITY ADVISOR",
        text: "Osoba zadužena za komunikaciju i pružanje savetodavne podrške u administrativnim i organizacionim zadacima.",
      },
      {
        title: "MOBILITY ASSISTANCE",
        text: "Osoba zadužena za organizaciju i zakazivanje svih aktivnosti vezanih za vozilo, uključujući servise, zamenu pneumatika, registraciju i druge potrebne intervencije, uz pružanje operativne podrške i koordinaciju svih obaveza u vezi sa vozilom.",
      },
    ],
  },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Services needed by the interval rule: every 15.000 km or once a year, whichever comes first. */
export function suggestedServices(termMonths: number, contractedKm: number): number {
  return Math.max(Math.floor(contractedKm / PRICING.serviceIntervalKm), Math.floor(termMonths / 12));
}

export interface OfferInput {
  clientName: string;
  preparedBy: string;
  car: OfferCar;
  termMonths: number;
  contractedKm: number;
  packageId: string;
  servicesCount: number;
  monthlyRateOverrideEur?: number;
  isDraft: boolean;
}

export function buildOffer(input: OfferInput): Offer {
  const pkg = PACKAGES.find((p) => p.id === input.packageId);
  if (!pkg) {
    throw new Error(`Unknown package "${input.packageId}". Available: ${PACKAGES.map((p) => p.id).join(", ")}`);
  }
  const { car, termMonths, contractedKm, servicesCount } = input;
  const price = car.priceEur;

  const costLines: CostLine[] = [
    {
      label: "Vozilo (amortizacija i finansiranje)",
      monthlyEur: price * PRICING.vehicleMonthlyRate,
      note: `${(PRICING.vehicleMonthlyRate * 100).toFixed(1)}% vrednosti vozila mesečno`,
    },
    { label: "Kasko osiguranje", monthlyEur: (price * PRICING.insuranceYearlyRate) / 12 },
    { label: "Registracija", monthlyEur: PRICING.registrationYearlyEur / 12 },
    {
      label: `Servisi (${servicesCount} × ${PRICING.servicePriceEur} €)`,
      monthlyEur: (servicesCount * PRICING.servicePriceEur) / termMonths,
    },
    {
      label: "Pneumatici",
      monthlyEur: ((contractedKm / PRICING.tiresSetKm) * PRICING.tiresSetEur) / termMonths,
    },
    { label: "Telematika", monthlyEur: PRICING.telematicsMonthlyEur },
  ];
  const costs = costLines.reduce((sum, l) => sum + l.monthlyEur, 0);
  costLines.push({
    label: `BizRent marža (${Math.round(PRICING.marginRate * 100)}%)`,
    monthlyEur: costs * PRICING.marginRate,
  });
  for (const line of costLines) line.monthlyEur = round2(line.monthlyEur);

  const calculated = Math.round(costs * (1 + PRICING.marginRate) * pkg.rateFactor);
  const overridden = input.monthlyRateOverrideEur !== undefined;
  const monthlyRate = overridden ? Math.round(input.monthlyRateOverrideEur!) : calculated;

  const now = new Date();
  // Same shape as the template's number: 7 digits, here DDMMYY plus a sequence digit is not
  // available without a database, so use day-of-year time digits to stay unique enough.
  const offerNumber = String(now.getTime()).slice(-9, -2);

  return {
    offerNumber,
    createdAt: now.toISOString(),
    preparedBy: input.preparedBy,
    clientName: input.clientName,
    car,
    termMonths,
    contractedKm,
    packageId: pkg.id,
    packageName: pkg.name,
    packageItems: pkg.items(car),
    servicesCount,
    costLines,
    calculatedMonthlyEur: calculated,
    monthlyRateEur: monthlyRate,
    rateOverridden: overridden,
    depositEur: monthlyRate * PRICING.depositMonths,
    serviceIntervalKm: PRICING.serviceIntervalKm,
    isDraft: input.isDraft,
  };
}
