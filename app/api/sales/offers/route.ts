import { randomBytes } from "node:crypto";
import { requireEmployee } from "@/auth";
import { blankOffer } from "@/lib/offer-blank";
import { BadRequest, isUuid, jsonBody, salesApi } from "@/lib/sales/http";
import { createOfferRow, getLead, listOffers } from "@/lib/sales/store";

/** Every offer made in the panel, newest first. */
export async function GET() {
  return salesApi(async () => ({ offers: await listOffers() }));
}

/** Starts an offer written by hand, for a lead or on its own. It opens in the editor. */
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
