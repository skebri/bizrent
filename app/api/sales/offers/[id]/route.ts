import { clientOffer, offerInternal } from "@/lib/offer-input";
import { BadRequest, isUuid, jsonBody, salesApi, text } from "@/lib/sales/http";
import {
  getOfferContent,
  updateOfferContent,
  createClientRow,
  createRentalRow,
  getLead,
  getOffer,
  getOfferData,
  setOfferStatus,
  updateLeadRow,
} from "@/lib/sales/store";
import { isOfferStatus, isRentalType, leadName } from "@/lib/sales/types";
import type { Offer } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const PHOTO = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;

/** The offer with its full content, for the editor. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const [offer, content] = await Promise.all([getOffer(id), getOfferContent(id)]);
    return offer && content ? { offer, data: content.data, photo: content.photo, internal: content.internal ?? null } : null;
  });
}

/** Saves the offer as changed in the editor. The client link stays the same and shows the new version. */
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const existing = await getOffer(id);
    if (!existing) return null;
    const body = await jsonBody(req);
    if (!body.data || typeof body.data !== "object") throw new BadRequest("Nedostaje ponuda.");
    const data = clientOffer(body.data as Offer);
    const fileOnly = body.fileOnly === true && Boolean(existing.fileName);
    const title = `${data.car.brand} ${data.car.model}`.trim().slice(0, 200);
    if (!title && !fileOnly) throw new BadRequest("Upišite marku i model vozila.");
    let photo: string | null | undefined;
    if (body.photo === null) photo = null;
    else if (typeof body.photo === "string") {
      if (!PHOTO.test(body.photo) || body.photo.length > 3_000_000) throw new BadRequest("Fotografija je prevelika ili nije JPG/PNG.");
      photo = body.photo;
    }
    await updateOfferContent(id, {
      offerNumber: data.offerNumber,
      title: title || existing.fileName || "Ponuda",
      monthlyRateEur: data.monthlyRateEur,
      rateSuffix: data.rateSuffix,
      data,
      photo,
      fileOnly,
      internal: offerInternal(body.internal as Parameters<typeof offerInternal>[0]),
    });
    return { offer: await getOffer(id) };
  });
}

/**
 * Sets the outcome of an offer. Accepting it marks the lead as won and, the first time,
 * creates the client (if the lead has none) and a rental "in preparation" filled in from the offer.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const offer = await getOffer(id);
    if (!offer) return null;
    const body = await jsonBody(req);
    if (!isOfferStatus(body.status)) throw new BadRequest("Nepoznat status ponude.");
    const lostReason = body.status === "odbijena" ? (text(body.lostReason, 200) ?? "") : "";

    let rentalId: string | null = null;
    let clientId: string | null = null;
    if (body.status === "prihvacena" && offer.leadId) {
      const lead = await getLead(offer.leadId);
      const stored = await getOfferData(id);
      if (lead) {
        clientId = lead.clientId;
        if (!clientId) {
          const client = await createClientRow({
            kind: lead.personKind,
            name: lead.companyName || leadName(lead),
            contactPerson: lead.companyName ? leadName(lead) : "",
            email: lead.email ?? "",
            phone: lead.phone,
          });
          clientId = client.id;
        }
        await updateLeadRow(lead.id, { clientId, stage: "dobijen", stageManual: true });
        // Only the first acceptance creates a rental; accepting again after a correction does not duplicate it.
        if (stored && !stored.rentalId) {
          const data = stored.data as Offer;
          const rental = await createRentalRow({
            clientId,
            rentalType: isRentalType(data.rentalType) ? data.rentalType : "car_subscription",
            status: "priprema",
            vehicle: offer.title,
            termMonths: Number.isFinite(data.termMonths) ? Math.round(data.termMonths) : null,
            monthlyRateEur: offer.monthlyRateEur,
            contractedKm: Number.isFinite(data.contractedKm) ? Math.round(data.contractedKm) : null,
            packageName: String(data.packageName ?? "").slice(0, 120),
            offerNumber: offer.offerNumber,
          });
          rentalId = rental.id;
        }
      }
    }
    await setOfferStatus(id, body.status, lostReason, rentalId);
    return { offer: await getOffer(id), rentalId, clientId };
  });
}
