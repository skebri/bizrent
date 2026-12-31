import { BadRequest, isUuid, jsonBody, salesApi, text } from "@/lib/sales/http";
import { deleteClientRow, getClient, listRentals, updateClientRow, type ClientPatch } from "@/lib/sales/store";
import { isClientKind } from "@/lib/sales/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const client = await getClient(id);
    return client && { client, rentals: await listRentals(id) };
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const body = await jsonBody(req);
    const patch: ClientPatch = {
      name: text(body.name),
      pib: text(body.pib, 20),
      mb: text(body.mb, 20),
      contactPerson: text(body.contactPerson),
      email: text(body.email, 200),
      phone: text(body.phone, 60),
      address: text(body.address, 400),
      notes: text(body.notes, 5000),
    };
    if (patch.name === "") throw new BadRequest("Naziv klijenta ne može biti prazan.");
    if (body.kind !== undefined) {
      if (!isClientKind(body.kind)) throw new BadRequest("Nepoznata vrsta klijenta.");
      patch.kind = body.kind;
    }
    const client = await updateClientRow(id, patch);
    return client && { client };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    await deleteClientRow(id);
    return { ok: true };
  });
}
