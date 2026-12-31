import { salesApi } from "@/lib/sales/http";
import { overviewNumbers } from "@/lib/sales/store";
import { cachedCampaigns, syncStatus } from "@/lib/sales/sync";
import type { Overview } from "@/lib/sales/types";

export async function GET() {
  return salesApi(async (): Promise<Overview> => {
    const [numbers, campaigns, sync] = await Promise.all([overviewNumbers(), cachedCampaigns(), syncStatus()]);
    return { ...numbers, campaigns, sync };
  });
}
