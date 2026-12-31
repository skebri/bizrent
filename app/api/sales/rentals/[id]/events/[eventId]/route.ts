import { isUuid, salesApi } from "@/lib/sales/http";
import { deleteRentalEvent, listRentalEvents } from "@/lib/sales/store";

type Ctx = { params: Promise<{ id: string; eventId: string }> };

/** Removes a log entry. What it had carried over to the rental stays as it is. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id, eventId } = await params;
  return salesApi(async () => {
    if (!isUuid(id) || !isUuid(eventId)) return null;
    await deleteRentalEvent(id, eventId);
    return { events: await listRentalEvents(id) };
  });
}
