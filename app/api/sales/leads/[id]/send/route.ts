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
 * With `offerId` or `offerIds`, those offers are marked as sent and the lead moves to "Ponuda poslata".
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
    // One email can carry several offers, e.g. two cars the lead asked about or a fleet request.
    const wanted = [...(Array.isArray(body.offerIds) ? body.offerIds : []), body.offerId].filter((v) => v !== undefined && v !== null);
    if (wanted.length > 20 || !wanted.every(isUuid)) throw new BadRequest("Ponuda nije pronađena.");
    const sentOffers = [];
    for (const offerId of new Set(wanted as string[])) {
      const found = await getLeadOffer(id, offerId);
      if (!found) throw new BadRequest("Ponuda nije pronađena.");
      sentOffers.push(found);
    }
    const offer = sentOffers[0] ?? null;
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
      for (const o of sentOffers) await markOfferSent(o.id);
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
