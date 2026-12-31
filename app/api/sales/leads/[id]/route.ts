import { requireEmployee } from "@/auth";
import { checkpointConfigured, ddPatch, requestCheckpointReport } from "@/lib/sales/due-diligence";
import { BadRequest, emailOrNull, isUuid, jsonBody, salesApi, text } from "@/lib/sales/http";
import { deleteLeadRow, getLead, listLeadActivities, updateLeadRow, type LeadPatch } from "@/lib/sales/store";
import { pushLeadEdit } from "@/lib/sales/sync";
import { isLeadChannel, isLeadDirection, isLeadStage, isPersonKind } from "@/lib/sales/types";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const lead = await getLead(id);
    return lead && { lead, activities: await listLeadActivities(id), checkpointReady: checkpointConfigured() };
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const before = await getLead(id);
    if (!before) return null;
    const body = await jsonBody(req);
    const patch: LeadPatch = {
      email: emailOrNull(body.email),
      firstName: text(body.firstName),
      lastName: text(body.lastName),
      companyName: text(body.companyName),
      jobTitle: text(body.jobTitle),
      phone: text(body.phone, 60),
      linkedinUrl: text(body.linkedinUrl),
      notes: text(body.notes, 5000),
    };
    if (body.personKind !== undefined) {
      if (!isPersonKind(body.personKind)) throw new BadRequest("Izaberite fizičko ili pravno lice.");
      patch.personKind = body.personKind;
    }
    if (body.runCheckpoint === true) {
      // Not connected yet: this explains that to the user. Once it is, its report fills the same fields.
      const report = await requestCheckpointReport(before);
      Object.assign(patch, {
        ddStatus: report.status,
        ddSource: "checkpoint",
        ddReference: report.reference,
        ddNote: report.note,
        ddChecks: JSON.stringify(Object.fromEntries(report.passedChecks.map((c) => [c, true]))),
        ddCheckedAt: new Date().toISOString(),
        ddCheckedBy: "Checkpoint",
      });
    } else {
      const session = await requireEmployee();
      const kind = isPersonKind(body.personKind) ? body.personKind : before.personKind;
      Object.assign(patch, ddPatch(body, kind, before, session?.user?.name ?? session?.user?.email ?? ""));
    }
    if (body.channel !== undefined) patch.channel = isLeadChannel(body.channel) ? body.channel : null;
    if (body.direction !== undefined) patch.direction = isLeadDirection(body.direction) ? body.direction : null;
    if (body.stage !== undefined) {
      if (!isLeadStage(body.stage)) throw new BadRequest("Nepoznat status.");
      patch.stage = body.stage;
      patch.stageManual = true;
    }
    // Handing the stage back to lemlist: the next sync sets it from the lemlist state again.
    if (body.stageManual === false) patch.stageManual = false;
    let lead = await updateLeadRow(id, patch);
    if (!lead) return null;
    const pushed = (["firstName", "lastName", "companyName", "jobTitle"] as const).some((k) => lead![k] !== before[k]);
    if (pushed && lead.lemlistLeadId) {
      lead = (await updateLeadRow(id, { syncError: await pushLeadEdit(lead) })) ?? lead;
    }
    return { lead };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    await deleteLeadRow(id);
    return { ok: true };
  });
}
