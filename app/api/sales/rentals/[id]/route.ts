import { BadRequest, isUuid, jsonBody, salesApi } from "@/lib/sales/http";
import { rentalPatch } from "@/lib/sales/rental-input";
import { deleteRentalRow, getRental, updateRentalRow } from "@/lib/sales/store";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const patch = rentalPatch(await jsonBody(req));
    if (patch.vehicle === "") throw new BadRequest("Vozilo ne može biti prazno.");
    if (typeof patch.currentKm === "number") {
      // Remember the day the odometer reading changed.
      const before = await getRental(id);
      if (before && before.currentKm !== patch.currentKm) patch.kmUpdatedOn = new Date().toISOString().slice(0, 10);
    }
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
