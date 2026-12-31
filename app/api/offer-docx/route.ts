import { requireEmployee } from "@/auth";
import { buildOfferDocx } from "@/lib/docx";
import { safeSiteUrl } from "@/lib/tools";
import type { Offer } from "@/lib/types";

export const maxDuration = 60;

const str = (v: unknown, max = 300): string => (typeof v === "string" ? v.slice(0, max) : "");
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The offer comes back from the browser, so keep only the fields the document needs, with bounded sizes. */
function sanitize(input: Offer & { photoBase64?: unknown }): Offer {
  const { photoBase64: _photo, ...raw } = input;
  void _photo;
  const car = raw.car ?? ({} as Offer["car"]);
  return {
    ...raw,
    offerNumber: str(raw.offerNumber, 20),
    clientName: str(raw.clientName, 200),
    productTitle: str(raw.productTitle, 60),
    packageName: str(raw.packageName, 120),
    serviceLevel: raw.serviceLevel === "standard" ? "standard" : "full",
    serviceIntervalKm: numOrNull(raw.serviceIntervalKm) ?? 15000,
    summary: (Array.isArray(raw.summary) ? raw.summary : []).slice(0, 12).map((l) => ({
      label: str(l?.label, 80),
      value: str(l?.value, 80),
      suffix: l?.suffix ? str(l.suffix, 40) : undefined,
    })),
    packageItems: (Array.isArray(raw.packageItems) ? raw.packageItems : []).slice(0, 20).map((i) => ({
      title: str(i?.title, 120),
      text: str(i?.text, 1000),
    })),
    car: {
      brand: str(car.brand, 60),
      model: str(car.model, 120),
      engineCcm: numOrNull(car.engineCcm),
      powerKw: numOrNull(car.powerKw),
      fuel: str(car.fuel, 60) || null,
      gearbox: str(car.gearbox, 60) || null,
      year: numOrNull(car.year),
      color: str(car.color, 60) || null,
      seats: numOrNull(car.seats),
      mileageKm: numOrNull(car.mileageKm),
      priceEur: numOrNull(car.priceEur) ?? 0,
      url: safeSiteUrl(car.url),
      imageUrl: safeSiteUrl(car.imageUrl),
      equipment: (Array.isArray(car.equipment) ? car.equipment : []).slice(0, 150).map((e) => str(e, 200)).filter(Boolean),
    },
  };
}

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
