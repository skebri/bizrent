import { buildOffer } from "@/lib/pricing";
import { BadRequest, jsonBody, numberOrNull, salesApi, text } from "@/lib/sales/http";
import { PRODUCTS } from "@/lib/catalog";

/**
 * Works out an offer by BizRent's price list for the editor: the "Ponuda" lines, the package texts and the rate.
 * Nothing is saved; the editor puts the result into the form, where it can still be changed.
 */
export async function POST(req: Request) {
  return salesApi(async () => {
    const body = await jsonBody(req);
    const product = PRODUCTS.find((p) => p.id === body.rentalType);
    if (!product) throw new BadRequest("Izaberite tip najma.");
    const need = (v: unknown, label: string, max?: number): number => {
      const n = numberOrNull(v, max);
      if (n == null) throw new BadRequest(`Upišite: ${label}.`);
      return n;
    };
    const carPriceEur = need(body.carPriceEur, "vrednost vozila", 2_000_000);
    if (carPriceEur <= 0) throw new BadRequest("Upišite vrednost vozila.");
    try {
      const offer = buildOffer({
        clientName: "",
        preparedBy: "",
        rentalType: product.id,
        serviceLevel: body.serviceLevel === "standard" ? "standard" : "full",
        packageId: body.packageId === "pro" ? "pro" : "essential",
        car: {
          brand: text(body.brand, 60) ?? "",
          model: "",
          engineCcm: null,
          powerKw: null,
          fuel: null,
          gearbox: null,
          year: null,
          color: null,
          seats: null,
          mileageKm: null,
          priceEur: carPriceEur,
          url: null,
          imageUrl: null,
          equipment: [],
        },
        termMonths: Math.round(need(body.termMonths, "period najma", 120)),
        contractedKm: Math.round(need(body.contractedKm, "ugovorenu kilometražu", 2_000_000)),
        servicesCount: Math.round(numberOrNull(body.servicesCount, 60) ?? 0),
        downPaymentPercent: numberOrNull(body.downPaymentPercent, 100) ?? undefined,
        buyoutPercent: numberOrNull(body.buyoutPercent, 100) ?? undefined,
        brakeServicesCount: numberOrNull(body.brakeServicesCount, 30) ?? undefined,
        detailingCount: numberOrNull(body.detailingCount, 120) ?? undefined,
        feePercent: numberOrNull(body.feePercent, 100) ?? undefined,
        isDraft: false,
      });
      return {
        rentalType: offer.rentalType,
        productTitle: offer.productTitle,
        serviceLevel: offer.serviceLevel,
        packageId: offer.packageId,
        packageName: offer.packageName,
        packageItems: offer.packageItems,
        summary: offer.summary,
        monthlyRateEur: offer.monthlyRateEur,
        rateSuffix: offer.rateSuffix,
        termMonths: offer.termMonths,
        contractedKm: offer.contractedKm,
        servicesCount: offer.servicesCount,
        costLines: offer.costLines,
        costItems: offer.costItems,
        feePercent: offer.feePercent,
      };
    } catch (err) {
      // buildOffer explains in English which option does not exist; the editor shows a Serbian line.
      console.warn("offer calc", err);
      throw new BadRequest("Ovaj tip najma nema tu kombinaciju perioda, paketa ili procenata. Proverite izbor ili upišite stavke ručno.");
    }
  });
}
