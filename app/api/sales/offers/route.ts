import { randomBytes } from "node:crypto";
import { requireEmployee } from "@/auth";
import { blankOffer } from "@/lib/offer-blank";
import { clientOffer, offerInternal } from "@/lib/offer-input";
import type { Offer } from "@/lib/types";
import { BadRequest, isUuid, jsonBody, salesApi } from "@/lib/sales/http";
import { createOfferRow, getLead, listOffers } from "@/lib/sales/store";

/** Every offer made in the panel, newest first. */
export async function GET() {
  return salesApi(async () => ({ offers: await listOffers() }));
}

/**
 * With `offer`: stores an offer the assistant made, for a lead or on its own, so nothing made in the chat is lost.
 * Without it: starts an offer written by hand, which opens in the editor.
 */
export async function POST(req: Request) {
  return salesApi(async () => {
    const body = await jsonBody(req);
    let leadId: string | null = null;
    let clientName = "";
    if (body.leadId != null) {
      const lead = isUuid(body.leadId) ? await getLead(body.leadId) : null;
      if (!lead) throw new BadRequest("Lead nije pronađen.");
      leadId = lead.id;
      clientName = lead.companyName || [lead.firstName, lead.lastName].filter(Boolean).join(" ");
    }
    const session = await requireEmployee();
    const author = session?.user?.name ?? session?.user?.email ?? "";
    if (body.offer && typeof body.offer === "object") {
      // The stored copy is what the client sees, so the internal cost build-up is kept apart.
      const made = clientOffer(body.offer as Offer);
      if (!made.car.brand || made.summary.length === 0) throw new BadRequest("Ponuda nije potpuna.");
      const photo =
        typeof body.photo === "string" && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(body.photo) && body.photo.length < 3_000_000
          ? body.photo
          : null;
      const stored = await createOfferRow({
        leadId,
        token: randomBytes(24).toString("base64url"),
        offerNumber: made.offerNumber,
        title: `${made.car.brand} ${made.car.model}`.trim().slice(0, 200),
        monthlyRateEur: made.monthlyRateEur,
        rateSuffix: String(made.rateSuffix ?? "").slice(0, 40),
        data: made,
        internal: offerInternal(body.offer as Offer),
        photo,
        createdBy: author,
      });
      return { offer: stored };
    }
    const offer = blankOffer(author, clientName);
    const saved = await createOfferRow({
      leadId,
      origin: "rucno",
      token: randomBytes(24).toString("base64url"),
      offerNumber: offer.offerNumber,
      title: "Nova ponuda",
      monthlyRateEur: 0,
      rateSuffix: offer.rateSuffix,
      data: offer,
      photo: null,
      createdBy: author,
    });
    return { offer: saved };
  });
}
