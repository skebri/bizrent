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
    termsMonths: [6, 12, 24],
    kmOptions: { per: "month", values: [1500, 3000, 5000] },
    depositMonths: 2,
    depositNote: "Depozit zavisi od vozila (na sajtu 2 ili 3 mesečne rate). Podrazumevano 2 rate.",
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

const REGISTRACIJA: PackageItem = {
  title: "REGISTRACIJA",
  text: "Tehnički pregled, zeleni karton, saobraćajna dozvola, usluga registracije i registarske tablice. Žuti karton opciono.",
};
const ADVISOR: PackageItem = {
  title: "MOBILITY ADVISOR",
  text: "Osoba zadužena za komunikaciju i savetodavnu podršku u administrativnim i organizacionim zadacima.",
};
const KASKO: Record<PackageId, PackageItem> = {
  essential: {
    title: "KASKO OSIGURANJE",
    text: "Fiksno učešće u šteti od 250 € do 650 €, zavisno od vozila. Relativno učešće 10% iznosa štete.",
  },
  pro: {
    title: "KASKO OSIGURANJE",
    text: "Fiksno učešće u šteti od 150 € do 650 €, zavisno od vozila, ili relativno učešće 5% iznosa štete.",
  },
};
const GUME: Record<PackageId, PackageItem> = {
  essential: {
    title: "GUME",
    text: "Standard klasa. Zamena guma, nabavka zimskih i letnjih guma i čuvanje guma (hotel za gume).",
  },
  pro: {
    title: "GUME",
    text: "Premium klasa. Zamena guma, nabavka zimskih i letnjih guma i čuvanje guma. Smart Drive paket za gume: popravka na licu mesta, zamena rezervnom gumom, šlep do vulkanizera, nabavka i montaža guma bez troškova.",
  },
};
const FLEET: Record<PackageId, PackageItem> = {
  essential: {
    title: "FLEET ASSISTANCE",
    text: "Opciono. Osoba koja preuzima brigu o vozilu i obavlja zadatke na terenu.",
  },
  pro: {
    title: "FLEET ASSISTANCE",
    text: "Uključeno, na teritoriji Beograda. Osoba koja preuzima brigu o vozilu i obavlja zadatke na terenu.",
  },
};
const ROADSIDE_PRO: PackageItem = {
  title: "POMOĆ NA PUTU",
  text: "24/7, šlep do najbližeg ovlašćenog servisa u slučaju kvara ili oštećenja guma. Srbija i Evropa (AMSS).",
};

export function packageName(level: ServiceLevel, pkg: PackageId): string {
  return `${level === "full" ? "FULL" : "STANDARD"} SERVICE – ${pkg === "pro" ? "PRO" : "ESSENTIAL"} PACKAGE`;
}

export function packageItems(product: RentalType, level: ServiceLevel, pkg: PackageId): PackageItem[] {
  if (level === "standard") return [REGISTRACIJA, KASKO[pkg], ADVISOR];

  if (product === "car_subscription") {
    return [
      REGISTRACIJA,
      KASKO[pkg],
      GUME[pkg],
      {
        title: "ODRŽAVANJE",
        text:
          pkg === "pro"
            ? "Redovno i vanredno održavanje vozila. Detailing jednom. Zaštitne PPF folije za premium automobile."
            : "Redovno i vanredno održavanje vozila. Detailing jednom, zavisno od trajanja zakupa.",
      },
      {
        title: "ZAMENSKO VOZILO",
        text:
          pkg === "pro"
            ? "Kvar pod garancijom: neograničeno.\nSaobraćajna nezgoda krivicom drugog učesnika: 10 dana.\nSaobraćajna nezgoda krivicom korisnika: 7 dana."
            : "Kvar pod garancijom: neograničeno.\nSaobraćajna nezgoda krivicom drugog učesnika: 7 dana.\nSaobraćajna nezgoda krivicom korisnika: uz doplatu.",
      },
      pkg === "pro" ? ROADSIDE_PRO : { title: "POMOĆ NA PUTU", text: "24/7, uz doplatu." },
      ADVISOR,
      FLEET[pkg],
    ];
  }

  // Lease to Own (full service) and Business Rent share the same package text.
  const items: PackageItem[] = [
    REGISTRACIJA,
    KASKO[pkg],
    GUME[pkg],
    {
      title: "ODRŽAVANJE",
      text:
        pkg === "pro"
          ? "Redovno i vanredno održavanje vozila. Detailing jednom ili dva puta, zavisno od trajanja najma. Zaštitne PPF folije opciono."
          : "Redovno i vanredno održavanje vozila. Detailing jednom.",
    },
    {
      title: "ZAMENSKO VOZILO",
      text:
        pkg === "pro"
          ? "10 dana godišnje, u svakoj situaciji. Neiskorišćeni dani se ne prenose u narednu godinu."
          : "7 dana godišnje u slučaju garancijske popravke. Neiskorišćeni dani se ne prenose u narednu godinu.",
    },
    pkg === "pro"
      ? ROADSIDE_PRO
      : {
          title: "POMOĆ NA PUTU",
          text: "24/7, šlep do najbližeg ovlašćenog servisa u slučaju kvara ili oštećenja guma. Srbija (Smart Drive) ili Srbija i Evropa (AMSS).",
        },
    ADVISOR,
  ];
  if (product === "business_rent" || pkg === "pro") items.push(FLEET[pkg]);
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
