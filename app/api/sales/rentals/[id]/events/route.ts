import { BadRequest, dateOrNull, isUuid, jsonBody, numberOrNull, salesApi, text } from "@/lib/sales/http";
import { createRentalEvent, getRental, listRentalEvents } from "@/lib/sales/store";
import { isEventKind, isTireSet } from "@/lib/sales/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    return { events: await listRentalEvents(id) };
  });
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id) || !(await getRental(id))) return null;
    const body = await jsonBody(req);
    if (!isEventKind(body.kind)) throw new BadRequest("Izaberite vrstu unosa.");
    const date = dateOrNull(body.date);
    if (!date) throw new BadRequest("Unesite datum.");
    const km = numberOrNull(body.km, 5_000_000);
    if (body.tiresOn !== undefined && !isTireSet(body.tiresOn)) throw new BadRequest("Nepoznata vrsta guma.");
    await createRentalEvent(id, {
      kind: body.kind,
      date,
      km: km == null ? null : Math.round(km),
      place: text(body.place) ?? "",
      costEur: numberOrNull(body.costEur) ?? null,
      note: text(body.note, 2000) ?? "",
      validUntil: dateOrNull(body.validUntil) ?? null,
      tiresOn: body.tiresOn,
    });
    // The rental comes back too, because logging an event moves its deadlines.
    return { events: await listRentalEvents(id), rental: await getRental(id) };
  });
}
