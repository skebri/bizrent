import { BadRequest, emailOrNull, jsonBody, salesApi, text } from "@/lib/sales/http";
import { requireEmployee } from "@/auth";
import { ddPatch, personKindOf } from "@/lib/sales/due-diligence";
import { lemlistConfigured } from "@/lib/sales/lemlist";
import { createLeadRow, listLeads, updateLeadRow } from "@/lib/sales/store";
import { pushNewLead } from "@/lib/sales/sync";
import { isLeadChannel, isLeadDirection, isLeadStage } from "@/lib/sales/types";

export const maxDuration = 60;

export async function GET() {
  return salesApi(async () => ({ leads: await listLeads() }));
}

export async function POST(req: Request) {
  return salesApi(async () => {
    const body = await jsonBody(req);
    const email = emailOrNull(body.email) ?? null;
    const companyName = text(body.companyName) ?? "";
    const personKind = personKindOf(body, companyName);
    const session = await requireEmployee();
    const data = {
      ...ddPatch(body, personKind, null, session?.user?.name ?? session?.user?.email ?? ""),
      personKind,
      email,
      firstName: text(body.firstName) ?? "",
      lastName: text(body.lastName) ?? "",
      companyName,
      jobTitle: text(body.jobTitle) ?? "",
      phone: text(body.phone, 60) ?? "",
      linkedinUrl: text(body.linkedinUrl) ?? "",
      notes: text(body.notes, 5000) ?? "",
      channel: isLeadChannel(body.channel) ? body.channel : null,
      direction: isLeadDirection(body.direction) ? body.direction : null,
      stage: isLeadStage(body.stage) ? body.stage : "novi",
      stageManual: isLeadStage(body.stage) && body.stage !== "novi",
    };
    if (!email && !data.firstName && !data.lastName && !data.companyName) {
      throw new BadRequest("Unesite bar ime, firmu ili email.");
    }
    const campaignId = text(body.campaignId, 60);
    if (campaignId && !email) throw new BadRequest("Za dodavanje u lemlist kampanju potreban je email.");
    let lead = await createLeadRow(data);
    if (campaignId && lemlistConfigured()) {
      lead = (await updateLeadRow(lead.id, await pushNewLead(lead, campaignId))) ?? lead;
    }
    return { lead };
  });
}
