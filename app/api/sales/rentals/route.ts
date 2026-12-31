import { BadRequest, isUuid, jsonBody, salesApi } from "@/lib/sales/http";
import { rentalPatch } from "@/lib/sales/rental-input";
import { createRentalRow, getClient, listRentals } from "@/lib/sales/store";

export async function GET() {
  return salesApi(async () => ({ rentals: await listRentals() }));
}

export async function POST(req: Request) {
  return salesApi(async () => {
    const body = await jsonBody(req);
    if (!isUuid(body.clientId) || !(await getClient(body.clientId))) throw new BadRequest("Izaberite klijenta.");
    const patch = rentalPatch(body);
    if (!patch.vehicle) throw new BadRequest("Unesite vozilo.");
    if (typeof patch.currentKm === "number") patch.kmUpdatedOn = new Date().toISOString().slice(0, 10);
    return { rental: await createRentalRow({ ...patch, clientId: body.clientId }) };
  });
}
