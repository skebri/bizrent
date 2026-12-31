"use client";

import type { Offer } from "@/lib/types";
import { OfferDocument } from "./OfferCard";

export default function PublicOffer({ offer, photo }: { offer: Offer; photo: string | null }) {
  return (
    <div className="print-flow min-h-full bg-surface py-4">
      <div className="no-print mx-auto mb-3 flex max-w-[210mm] items-center justify-between px-3">
        <div className="text-sm text-ink-muted">
          BizRent ponuda {offer.offerNumber} · {offer.car.brand} {offer.car.model}
        </div>
        <button
          onClick={() => window.print()}
          className="rounded-full bg-panel-2 px-5 py-2 text-sm font-semibold text-white transition hover:bg-panel"
        >
          Sačuvaj kao PDF
        </button>
      </div>
      <div className="print-flow px-2">
        <OfferDocument offer={offer} photo={photo} />
      </div>
    </div>
  );
}
