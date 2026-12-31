import { BadRequest, isUuid, jsonBody, salesApi } from "@/lib/sales/http";
import { rentalPatch } from "@/lib/sales/rental-input";
import { deleteRentalRow, updateRentalRow } from "@/lib/sales/store";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const patch = rentalPatch(await jsonBody(req));
    if (patch.vehicle === "") throw new BadRequest("Vozilo ne može biti prazno.");
    const rental = await updateRentalRow(id, patch);
    return rental && { rental };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    await deleteRentalRow(id);
    return { ok: true };
  });
}
