import { salesApi } from "@/lib/sales/http";
import { isPersonKind } from "@/lib/sales/types";
import { salesStats } from "@/lib/sales/store";

/** Sales statistics for the last `days` days, or for everything when `days` is left out. */
export async function GET(req: Request) {
  return salesApi(async () => {
    const params = new URL(req.url).searchParams;
    const days = Number(params.get("days"));
    const kind = params.get("kind");
    const from = Number.isFinite(days) && days > 0 && days <= 3650 ? new Date(Date.now() - days * 86_400_000) : null;
    return salesStats(from, isPersonKind(kind) ? kind : null);
  });
}
