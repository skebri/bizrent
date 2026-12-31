import { salesApi } from "@/lib/sales/http";
import { listOffers } from "@/lib/sales/store";

/** Every offer made in the panel, newest first. */
export async function GET() {
  return salesApi(async () => ({ offers: await listOffers() }));
}
