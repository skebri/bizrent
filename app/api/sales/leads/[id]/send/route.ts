import { requireEmployee } from "@/auth";
import { BadRequest, isUuid, jsonBody, salesApi, text } from "@/lib/sales/http";
import { LemlistError } from "@/lib/sales/lemlist";
import { MailboxError } from "@/lib/sales/mailbox";
import { NoConversationError, sendToLead } from "@/lib/sales/messages";
import { getLead, getLeadOffer, markOfferSent, updateLeadRow } from "@/lib/sales/store";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/**
 * Writes to the lead: by email through lemlist or the connected Microsoft mailbox, or on LinkedIn through lemlist.
 * `manual: true` only records a message the seller sent from their own mail program.
 * With `offerId`, the offer is marked as sent and the lead moves to "Ponuda poslata".
 */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const lead = await getLead(id);
    if (!lead) return null;
    const body = await jsonBody(req);
    const message = text(body.message, 20_000) ?? "";
    if (message.length < 2) throw new BadRequest("Poruka je prazna.");
    const channel = body.channel === "linkedin" ? "linkedin" : "email";
    const offer = isUuid(body.offerId) ? await getLeadOffer(id, body.offerId) : null;
    if (body.offerId && !offer) throw new BadRequest("Ponuda nije pronađena.");
    const user = await requireEmployee();
    let via;
    try {
      via = await sendToLead(lead, {
        channel,
        text: message,
        subject: text(body.subject, 200) || (offer ? "Ponuda BizRent" : "BizRent"),
        author: user?.user?.name || user?.user?.email || "",
        manual: body.manual === true,
      });
    } catch (err) {
      if (err instanceof NoConversationError || err instanceof LemlistError || err instanceof MailboxError) {
        throw new BadRequest(`Poruka nije poslata. ${err.message}`);
      }
      throw err;
    }
    if (offer) {
      await markOfferSent(offer.id);
      // Won, lost and negotiating leads keep their status; earlier ones move to "offer sent".
      if (["novi", "kontaktiran", "zainteresovan"].includes(lead.stage)) {
        await updateLeadRow(id, { stage: "ponuda", stageManual: true });
      }
    } else if (lead.stage === "novi") {
      await updateLeadRow(id, { stage: "kontaktiran" });
    }
    return { ok: true, via };
  });
}
