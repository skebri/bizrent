import { fileResponse } from "@/lib/sales/file-response";
import { getOfferFile } from "@/lib/sales/store";

/** The ready-made file behind an offer link. Anyone with the link can download it, like the offer page itself. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return new Response("Not found", { status: 404 });
  const file = await getOfferFile({ token }).catch(() => null);
  return file ? fileResponse(file) : new Response("Not found", { status: 404 });
}
