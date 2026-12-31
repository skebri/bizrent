/**
 * Rental types, their options and the service packages, taken from bizrent.rs
 * (Car Subscription, Lease to Own and Business Rent pages) on 2026-12-31.
 * Update this file when the website changes.
 */
export type RentalType = "car_subscription" | "lease_to_own" | "business_rent";
export type PackageId = "essential" | "pro";
export type ServiceLevel = "full" | "standard";

export interface PackageItem {
  title: string;
  text: string;
}

export interface Product {
  id: RentalType;
  title: string;
  /** Who it is for, shown to the assistant. */
  audience: string;
  termsMonths: number[] | { min: number; max: number };
  kmOptions: { per: "month" | "year"; values: number[] };
  /** Number of monthly rates taken as deposit, or null when the product has no deposit. */
  depositMonths: number | null;
  depositNote: string;
  /** How the monthly rate is quoted on the offer. */
  rateSuffix: "+ PDV" | "sa PDV-om";
  serviceLevels: ServiceLevel[];
  notes: string[];
}

export const PRODUCTS: Product[] = [
  {
    id: "car_subscription",
    title: "Car Subscription",
    audience: "fizička i pravna lica",
    termsMonths: [6, 12, 24, 36],
    kmOptions: { per: "month", values: [1500, 3000, 5000] },
    depositMonths: 1,
    depositNote: "Garantni depozit: podrazumevano 1 mesečna rata, kao u dosadašnjim ponudama (na sajtu 2 ili 3 rate, zavisno od vozila).",
    rateSuffix: "+ PDV",
    serviceLevels: ["full"],
    notes: ["Svaki kilometar preko ugovorene kilometraže naplaćuje se 0,35 € sa PDV-om."],
  },
  {
    id: "lease_to_own",
    title: "Lease to Own",
    audience: "firme, preduzetnici i fizička lica",
    termsMonths: { min: 12, max: 60 },
    kmOptions: { per: "year", values: [15000, 30000, 40000] },
    depositMonths: null,
    depositNote: "Nema depozita. Učešće 10% do 50% bruto vrednosti vozila, otkup 10% do 20% vrednosti vozila.",
    rateSuffix: "sa PDV-om",
    serviceLevels: ["standard", "full"],
    notes: [
      "Standard service uključuje kasko osiguranje i registraciju. Full service uključuje i održavanje, gume, zamensko vozilo i pomoć na putu.",
    ],
  },
  {
    id: "business_rent",
    title: "Business Rent",
    audience: "isključivo firme i preduzetnici",
    termsMonths: [36, 48],
    kmOptions: { per: "year", values: [15000, 30000, 40000] },
    depositMonths: 2,
    depositNote: "Garantni depozit u visini 2 mesečne rate.",
    rateSuffix: "sa PDV-om",
    serviceLevels: ["full"],
    notes: ["Postoji i Enterprise paket čiji se uslovi dogovaraju pojedinačno; njega asistent ne obračunava."],
  },
];

const eur = (n: number) => n.toLocaleString("sr-RS");

/** Default kasko excess per package. The employee can set other amounts per offer. */
export const KASKO_DEFAULTS: Record<PackageId, { fixedEur: number; percent: number }> = {
  essential: { fixedEur: 200, percent: 10 },
  pro: { fixedEur: 150, percent: 5 },
};

export interface PackageOptions {
  /** Car brand, used for the authorised-service sentence. */
  brand?: string | null;
  kaskoFixedEur?: number;
  kaskoPercent?: number;
}

// Wording follows BizRent's hand-made offers; PRO additions follow the package tables on bizrent.rs.
const REGISTRACIJA: PackageItem = {
  title: "REGISTRACIJA VOZILA",
  text: "Usluga registracije vozila\n(Kompletna organizacija i trošak registracije uključeni su u cenu)",
};
const ADVISOR: PackageItem = {
  title: "MOBILITY ADVISOR",
  text: "Osoba zadužena za komunikaciju i pružanje savetodavne podrške u administrativnim i organizacionim zadacima.",
};
const ASSISTANCE: PackageItem = {
  title: "MOBILITY ASSISTANCE",
  text: "Osoba zadužena za organizaciju i zakazivanje svih aktivnosti vezanih za vozilo, uključujući servise, zamenu pneumatika, registraciju i druge potrebne intervencije, uz pružanje operativne podršku i koordinaciju svih obaveza u vezi sa vozilom.",
};
const TIRE_CHANGE: PackageItem = {
  title: "ZAMENA I SKLADIŠTE PNEUMATIKA",
  text: "Sezonska zamena zimskih i letnjih pneumatika, bez dodatnih troškova",
};

function kasko(pkg: PackageId, opts: PackageOptions): PackageItem {
  const fixed = opts.kaskoFixedEur ?? KASKO_DEFAULTS[pkg].fixedEur;
  const percent = opts.kaskoPercent ?? KASKO_DEFAULTS[pkg].percent;
  const limit = Math.round((fixed * 100) / percent);
  return {
    title: "KASKO OSIGURANJE",
    text: `Apsolutno učešće u šteti ${eur(fixed)}€ (fiksno do iznosa štete ${eur(limit)}€)\nRelativno učešće u šteti ${percent}% (procentualno iznosu štete preko ${eur(limit)}€)`,
  };
}

function tirePackage(pkg: PackageId): PackageItem {
  return pkg === "pro"
    ? {
        title: "PNEUMATIK PAKET - PRO",
        text: "1x set letnjih pneumatika premium klase\n1x set zimskih pneumatika premium klase\nSmart Drive paket: popravka na licu mesta, zamena rezervnim pneumatikom, šlep do vulkanizera, nabavka i montaža pneumatika bez troškova",
      }
    : { title: "PNEUMATIK PAKET - ESSENTIAL", text: "1x set letnjih pneumatika\n1x set zimskih pneumatika" };
}

function maintenance(product: RentalType, pkg: PackageId, opts: PackageOptions): PackageItem {
  const brand = opts.brand?.trim();
  let text = `Sva redovna održavanja i servisne intervencije vrše se u ${brand ? `${brand} ovlašćenom` : "ovlašćenom"} servisu, u skladu sa fabričkom specifikacijom proizvođača.`;
  if (pkg === "pro") {
    text +=
      product === "car_subscription"
        ? "\nDetailing vozila i zaštitne PPF folije za premium automobile."
        : "\nDetailing vozila jednom ili dva puta, zavisno od trajanja najma. Zaštitne PPF folije opciono.";
  }
  return { title: "ODRŽAVANJE VOZILA", text };
}

export function packageName(level: ServiceLevel, pkg: PackageId): string {
  return `${level === "full" ? "PUN SERVIS" : "STANDARDNI SERVIS"} – PAKET ${pkg === "pro" ? "PRO" : "ESSENTIAL"}`;
}

export function packageItems(
  product: RentalType,
  level: ServiceLevel,
  pkg: PackageId,
  opts: PackageOptions = {},
): PackageItem[] {
  if (level === "standard") return [REGISTRACIJA, kasko(pkg, opts), ADVISOR];

  const items: PackageItem[] = [
    REGISTRACIJA,
    TIRE_CHANGE,
    tirePackage(pkg),
    kasko(pkg, opts),
    maintenance(product, pkg, opts),
  ];
  if (pkg === "pro") {
    items.push(
      {
        title: "ZAMENSKO VOZILO",
        text:
          product === "car_subscription"
            ? "Kvar pod garancijom: neograničeno\nSaobraćajna nezgoda krivicom drugog učesnika: 10 dana\nSaobraćajna nezgoda krivicom korisnika: 7 dana"
            : "10 dana godišnje, u svakoj situaciji. Neiskorišćeni dani se ne prenose u narednu godinu.",
      },
      {
        title: "POMOĆ NA PUTU",
        text: "24/7, šlep do najbližeg ovlašćenog servisa u slučaju kvara ili oštećenja pneumatika. Srbija i Evropa (AMSS).",
      },
    );
  }
  items.push(ADVISOR, ASSISTANCE);
  if (pkg === "pro") {
    items.push({
      title: "FLEET ASSISTANCE",
      text: "Na teritoriji Beograda. Osoba koja preuzima brigu o vozilu i obavlja zadatke na terenu.",
    });
  }
  return items;
}

export function termAllowed(product: Product, months: number): boolean {
  return Array.isArray(product.termsMonths)
    ? product.termsMonths.includes(months)
    : months >= product.termsMonths.min && months <= product.termsMonths.max;
}

export function describeTerms(product: Product): string {
  return Array.isArray(product.termsMonths)
    ? product.termsMonths.join(", ") + " months"
    : `${product.termsMonths.min} to ${product.termsMonths.max} months`;
}
