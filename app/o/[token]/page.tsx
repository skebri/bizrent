import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicOffer from "@/components/PublicOffer";
import { sanitizeOffer } from "@/lib/offer-input";
import { requireEmployee } from "@/auth";
import { getOfferByToken, recordOfferView } from "@/lib/sales/store";
import type { Offer } from "@/lib/types";

export const metadata: Metadata = { title: "BizRent ponuda", robots: { index: false, follow: false } };

/** The offer as the client sees it. Anyone with the link can open it, so it carries no internal data. */
export default async function PublicOfferPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();
  const row = await getOfferByToken(token).catch(() => null);
  if (!row) notFound();
  // Count the client's visits, not the team's own previews.
  if (!(await requireEmployee().catch(() => null))) await recordOfferView(token).catch(() => {});
  const stored = sanitizeOffer(row.data as Offer);
  const offer: Offer = { ...stored, costLines: [], calculatedMonthlyEur: stored.monthlyRateEur, rateOverridden: false, preparedBy: "" };
  return <PublicOffer offer={offer} photo={row.photo} title={row.title} file={row.fileName ? { name: row.fileName, href: `/o/${token}/file`, only: row.fileOnly } : null} />;
}
