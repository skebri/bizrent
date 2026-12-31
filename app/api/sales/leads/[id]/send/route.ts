import { BadRequest, isUuid, jsonBody, salesApi, text } from "@/lib/sales/http";
import { LemlistError } from "@/lib/sales/lemlist";
import { NoConversationError, sendToLead } from "@/lib/sales/messages";
import { getLead, getLeadOffer, markOfferSent, updateLeadRow } from "@/lib/sales/store";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/** Emails the lead through lemlist. With `offerId`, the offer is marked as sent and the lead moves to "Ponuda poslata". */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const lead = await getLead(id);
    if (!lead) return null;
    const body = await jsonBody(req);
    const message = text(body.message, 20_000) ?? "";
    if (message.length < 2) throw new BadRequest("Poruka je prazna.");
    const offer = isUuid(body.offerId) ? await getLeadOffer(id, body.offerId) : null;
    if (body.offerId && !offer) throw new BadRequest("Ponuda nije pronađena.");
    try {
      await sendToLead(id, message, text(body.subject, 200) || "Ponuda BizRent");
    } catch (err) {
      if (err instanceof NoConversationError || err instanceof LemlistError) throw new BadRequest(`Mejl nije poslat. ${err.message}`);
      throw err;
    }
    if (offer) {
      await markOfferSent(offer.id);
      // Won, lost and negotiating leads keep their status; earlier ones move to "offer sent".
      if (["novi", "kontaktiran", "zainteresovan"].includes(lead.stage)) {
        await updateLeadRow(id, { stage: "ponuda", stageManual: true });
      }
    }
    return { ok: true };
  });
}
