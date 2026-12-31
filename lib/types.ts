import type { PackageId, RentalType, ServiceLevel } from "./catalog";

export interface CarListing {
  id: string;
  title: string;
  priceEur: number | null;
  year: number | null;
  mileageKm: number | null;
  fuel: string | null;
  gearbox: string | null;
  bodyType: string | null;
  brand: string | null;
  model: string | null;
  engineCcm: number | null;
  powerKw: number | null;
  color: string | null;
  seats: number | null;
  city: string | null;
  url: string;
  imageUrl: string | null;
  equipment: string[];
}

export interface OfferCar {
  brand: string;
  model: string;
  engineCcm: number | null;
  powerKw: number | null;
  fuel: string | null;
  gearbox: string | null;
  year: number | null;
  color: string | null;
  seats: number | null;
  mileageKm: number | null;
  priceEur: number;
  url: string | null;
  imageUrl: string | null;
  equipment: string[];
}

export interface CostLine {
  label: string;
  monthlyEur: number;
  note?: string;
}

/**
 * One row of the internal calculation, as the employee can edit it: a price, how many times it occurs,
 * and whether that is per month, per year or over the whole period.
 */
export interface CostItem {
  /** Stable key for the standard rows (tires, tireHotel, service, brakes, detailing, gps, registration, kasko, ...). */
  id: string;
  label: string;
  unitEur: number;
  qty: number;
  per: "month" | "year" | "term";
}

export interface Offer {
  offerNumber: string;
  createdAt: string;
  preparedBy: string;
  clientName: string;
  rentalType: RentalType;
  productTitle: string;
  serviceLevel: ServiceLevel;
  packageId: PackageId;
  packageName: string;
  packageItems: { title: string; text: string }[];
  car: OfferCar;
  termMonths: number;
  contractedKm: number;
  servicesCount: number;
  /** The "Ponuda" block of the document, in order. `value` is printed bold. */
  summary: { label: string; value: string; suffix?: string }[];
  /** Internal cost build-up. Never part of the client document. */
  costLines: CostLine[];
  /** The same build-up as editable rows, with the BizRent fee as a percentage on top. Internal as well. */
  costItems?: CostItem[];
  feePercent?: number;
  calculatedMonthlyEur: number;
  monthlyRateEur: number;
  rateSuffix: string;
  rateOverridden: boolean;
  serviceIntervalKm: number;
  isDraft: boolean;
}

/** Events streamed from /api/chat to the browser, one JSON object per line. */
/** A button the assistant offers; clicking it sends `message` as the employee's next message. */
export interface ChatOption {
  label: string;
  message: string;
}

export type ChatEvent =
  | { type: "text"; delta: string }
  | { type: "status"; text: string }
  | { type: "cars"; cars: CarListing[]; searchUrl: string; totalFound: number | null }
  | { type: "offer"; offer: Offer }
  | { type: "options"; question: string; options: ChatOption[] }
  | { type: "error"; message: string }
  | { type: "done"; messages: unknown[] };
