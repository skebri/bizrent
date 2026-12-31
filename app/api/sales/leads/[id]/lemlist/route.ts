import { BadRequest, isUuid, jsonBody, salesApi } from "@/lib/sales/http";
import { LemlistError, lemlistConfigured, markLead, type LlLeadMark } from "@/lib/sales/lemlist";
import { getLead, updateLeadRow } from "@/lib/sales/store";

export const maxDuration = 30;
type Ctx = { params: Promise<{ id: string }> };

const MARKS: LlLeadMark[] = ["interested", "notinterested", "pause", "resume"];

/** Marks the lead in lemlist (interested, not interested, pause, resume) and keeps the panel in step. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const lead = await getLead(id);
    if (!lead) return null;
    const mark = (await jsonBody(req)).action as LlLeadMark;
    if (!MARKS.includes(mark)) throw new BadRequest("Nepoznata radnja.");
    if (!lead.lemlistLeadId || !lemlistConfigured()) throw new BadRequest("Lead nije povezan sa lemlist-om.");
    try {
      await markLead(lead.lemlistLeadId, mark);
    } catch (err) {
      if (err instanceof LemlistError) throw new BadRequest(`lemlist nije prihvatio izmenu. ${err.message}`);
      throw err;
    }
    if (mark === "pause" || mark === "resume") return { lead: await updateLeadRow(id, { lemlistPaused: mark === "pause" }) };
    if (mark === "interested" && ["novi", "kontaktiran"].includes(lead.stage)) {
      return { lead: await updateLeadRow(id, { stage: "zainteresovan", stageManual: true }) };
    }
    if (mark === "notinterested" && !["dobijen", "izgubljen"].includes(lead.stage)) {
      return { lead: await updateLeadRow(id, { stage: "izgubljen", stageManual: true }) };
    }
    return { lead };
  });
}
