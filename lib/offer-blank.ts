import { packageItems, packageName, PRODUCTS } from "./catalog";
import { PRICING } from "./pricing";
import type { Offer } from "./types";

/** The starting point for an offer written by hand: BizRent's standard texts, with the car and the figures left empty. */
export function blankOffer(preparedBy: string, clientName: string): Offer {
  const product = PRODUCTS[0];
  const now = new Date();
  return {
    offerNumber: String(now.getTime()).slice(-9, -2),
    createdAt: now.toISOString(),
    preparedBy,
    clientName,
    rentalType: product.id,
    productTitle: product.title,
    serviceLevel: "full",
    packageId: "essential",
    packageName: packageName("full", "essential"),
    packageItems: packageItems(product.id, "full", "essential"),
    car: {
      brand: "",
      model: "",
      engineCcm: null,
      powerKw: null,
      fuel: null,
      gearbox: null,
      year: null,
      color: null,
      seats: null,
      mileageKm: null,
      priceEur: 0,
      url: null,
      imageUrl: null,
      equipment: [],
    },
    termMonths: 12,
    contractedKm: 0,
    servicesCount: 0,
    summary: [
      { label: "Period najma", value: "12 meseci" },
      { label: "Ugovorena kilometraža", value: "" },
      { label: "Mesečna rata 12mes", value: "", suffix: product.rateSuffix },
      { label: "Garantni depozit", value: "", suffix: product.rateSuffix },
    ],
    costLines: [],
    calculatedMonthlyEur: 0,
    monthlyRateEur: 0,
    rateSuffix: product.rateSuffix,
    rateOverridden: false,
    serviceIntervalKm: PRICING.serviceIntervalKm,
    isDraft: false,
  };
}
