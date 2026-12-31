import { timingSafeEqual } from "node:crypto";
import { salesApi } from "@/lib/sales/http";
import { runSync } from "@/lib/sales/sync";

export const maxDuration = 300;

/** Started by the "Sinhronizuj" button. */
export async function POST() {
  return salesApi(() => runSync());
}

/** Started by the daily Vercel cron, which sends CRON_SECRET as a bearer token. */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(`Bearer ${expected}`);
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return Response.json(await runSync());
  } catch (err) {
    console.error("lemlist cron sync", err);
    return Response.json({ ok: false }, { status: 500 });
  }
}
