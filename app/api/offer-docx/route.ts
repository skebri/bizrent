import { requireEmployee } from "@/auth";
import { buildOfferDocx } from "@/lib/docx";
import { sanitizeOffer as sanitize } from "@/lib/offer-input";
import type { Offer } from "@/lib/types";

export const maxDuration = 60;

async function loadPhoto(url: string | null): Promise<Buffer | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36" },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return data.length > 0 && data.length < 8_000_000 ? data : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  if (!(await requireEmployee())) return new Response("Unauthorized", { status: 401 });
  let offer: Offer;
  let uploaded: Buffer | null = null;
  try {
    const body = (await req.json()) as Offer & { photoBase64?: unknown };
    offer = sanitize(body);
    // A photo the employee added on the offer card (JPEG or PNG) wins over the listing photo.
    if (typeof body.photoBase64 === "string" && body.photoBase64.length < 5_500_000) {
      const data = Buffer.from(body.photoBase64, "base64");
      const jpeg = data[0] === 0xff && data[1] === 0xd8;
      const png = data[0] === 0x89 && data[1] === 0x50;
      if (jpeg || png) uploaded = data;
    }
    if (!offer.car.brand || offer.summary.length === 0) throw new Error("incomplete");
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const photo = uploaded ?? (await loadPhoto(offer.car.imageUrl));
  const docx = await buildOfferDocx(offer, photo);
  const name = `Ponuda ${offer.offerNumber} - ${offer.car.brand} ${offer.car.model}`.replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 100);
  return new Response(new Uint8Array(docx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="ponuda.docx"; filename*=UTF-8''${encodeURIComponent(name)}.docx`,
      "X-Offer-Photo": photo ? "included" : "missing",
      "Cache-Control": "no-store",
    },
  });
}
