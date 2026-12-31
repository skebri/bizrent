import { salesApi } from "@/lib/sales/http";
import { salesStats } from "@/lib/sales/store";

/** Sales statistics for the last `days` days, or for everything when `days` is left out. */
export async function GET(req: Request) {
  return salesApi(async () => {
    const days = Number(new URL(req.url).searchParams.get("days"));
    const from = Number.isFinite(days) && days > 0 && days <= 3650 ? new Date(Date.now() - days * 86_400_000) : null;
    return salesStats(from);
  });
}
