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
}

export interface CarDetails extends CarListing {
  description: string | null;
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
}

export interface CostLine {
  label: string;
  monthlyEur: number;
  note?: string;
}

export interface Offer {
  offerNumber: string;
  createdAt: string;
  preparedBy: string;
  clientName: string;
  car: OfferCar;
  termMonths: number;
  contractedKm: number;
  packageId: string;
  packageName: string;
  packageItems: { title: string; text: string }[];
  servicesCount: number;
  /** Internal cost build-up. Never printed on the client offer. */
  costLines: CostLine[];
  calculatedMonthlyEur: number;
  /** Monthly rate on the offer, net of PDV. Equals the calculated rate unless overridden. */
  monthlyRateEur: number;
  rateOverridden: boolean;
  depositEur: number;
  serviceIntervalKm: number;
  isDraft: boolean;
}

/** Events streamed from /api/chat to the browser, one JSON object per line. */
export type ChatEvent =
  | { type: "text"; delta: string }
  | { type: "status"; text: string }
  | { type: "cars"; cars: CarListing[]; searchUrl: string; totalFound: number | null }
  | { type: "offer"; offer: Offer }
  | { type: "error"; message: string }
  | { type: "done"; messages: unknown[] };
