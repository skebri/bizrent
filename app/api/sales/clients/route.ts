import { BadRequest, isUuid, jsonBody, salesApi, text } from "@/lib/sales/http";
import { createClientRow, getLead, listClients, updateLeadRow } from "@/lib/sales/store";
import { isClientKind } from "@/lib/sales/types";

export async function GET() {
  return salesApi(async () => ({ clients: await listClients() }));
}

/** Creates a client. With `leadId`, the lead is linked to it and marked as won. */
export async function POST(req: Request) {
  return salesApi(async () => {
    const body = await jsonBody(req);
    const name = text(body.name) ?? "";
    if (!name) throw new BadRequest("Unesite naziv klijenta.");
    const lead = isUuid(body.leadId) ? await getLead(body.leadId) : null;
    if (body.leadId && !lead) throw new BadRequest("Lead nije pronađen.");
    if (lead?.clientId) throw new BadRequest("Ovaj lead je već klijent.");
    const client = await createClientRow({
      kind: isClientKind(body.kind) ? body.kind : "pravno",
      name,
      pib: text(body.pib, 20) ?? "",
      mb: text(body.mb, 20) ?? "",
      contactPerson: text(body.contactPerson) ?? "",
      email: text(body.email, 200) ?? "",
      phone: text(body.phone, 60) ?? "",
      address: text(body.address, 400) ?? "",
      notes: text(body.notes, 5000) ?? "",
    });
    if (lead) await updateLeadRow(lead.id, { clientId: client.id, stage: "dobijen", stageManual: true });
    return { client: { ...client, leadId: lead?.id ?? null } };
  });
}
