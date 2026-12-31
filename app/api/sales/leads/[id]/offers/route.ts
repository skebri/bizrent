import { randomBytes } from "node:crypto";
import { requireEmployee } from "@/auth";
import { sanitizeOffer } from "@/lib/offer-input";
import { BadRequest, isUuid, jsonBody, salesApi } from "@/lib/sales/http";
import { createOfferRow, getLead, listLeadOffers } from "@/lib/sales/store";
import type { Offer } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => (isUuid(id) ? { offers: await listLeadOffers(id) } : null));
}

/** Saves an offer from the assistant for this lead and gives it a link the client can open. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id) || !(await getLead(id))) return null;
    const body = await jsonBody(req);
    if (!body.offer || typeof body.offer !== "object") throw new BadRequest("Nedostaje ponuda.");
    const clean = sanitizeOffer(body.offer as Offer);
    if (!clean.car.brand || clean.summary.length === 0 || !Number.isFinite(clean.monthlyRateEur)) {
      throw new BadRequest("Ponuda nije potpuna.");
    }
    // The stored copy is what the client sees, so the internal cost build-up is left out.
    const offer: Offer = { ...clean, costLines: [], calculatedMonthlyEur: clean.monthlyRateEur, rateOverridden: false, isDraft: false };
    const photo =
      typeof body.photo === "string" && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(body.photo) && body.photo.length < 3_000_000
        ? body.photo
        : null;
    const session = await requireEmployee();
    const saved = await createOfferRow({
      leadId: id,
      token: randomBytes(24).toString("base64url"),
      offerNumber: offer.offerNumber,
      title: `${offer.car.brand} ${offer.car.model}`.trim().slice(0, 200),
      monthlyRateEur: offer.monthlyRateEur,
      rateSuffix: String(offer.rateSuffix ?? "").slice(0, 40),
      data: offer,
      photo,
      createdBy: session?.user?.name ?? session?.user?.email ?? "",
    });
    return { offer: saved };
  });
}
