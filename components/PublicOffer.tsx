"use client";

import type { Offer } from "@/lib/types";
import { OfferDocument } from "./OfferCard";

const button = "rounded-full bg-panel-2 px-5 py-2 text-sm font-semibold text-white transition hover:bg-panel";

export default function PublicOffer({
  offer,
  photo,
  title,
  file,
}: {
  offer: Offer;
  photo: string | null;
  title: string;
  /** A ready-made file attached to the offer. With `only`, it is shown instead of the offer page. */
  file: { name: string; href: string; only: boolean } | null;
}) {
  if (file?.only) {
    return (
      <div className="flex min-h-full items-center justify-center bg-surface p-4">
        <div className="w-full max-w-md rounded-card border border-line bg-white p-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bizrent-logo.jpg" alt="BIZ RENT" className="mx-auto h-8" />
          <h1 className="mt-6 text-xl font-bold">BizRent ponuda {offer.offerNumber}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {title}
            {offer.clientName ? ` · ${offer.clientName}` : ""}
          </p>
          <a className={`${button} mt-6 inline-block`} href={file.href}>
            Preuzmi ponudu
          </a>
          <p className="mt-3 break-all text-xs text-ink-muted">{file.name}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="print-flow min-h-full bg-surface py-4">
      <div className="no-print mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-3">
        <div className="text-sm text-ink-muted">
          BizRent ponuda {offer.offerNumber} · {offer.car.brand} {offer.car.model}
        </div>
        <div className="flex gap-2">
          {file && (
            <a className="rounded-full border border-line bg-white px-5 py-2 text-sm font-semibold text-ink transition hover:border-ink/30 hover:bg-surface" href={file.href} title={file.name}>
              Preuzmi prilog
            </a>
          )}
          <button onClick={() => window.print()} className={button}>
            Sačuvaj kao PDF
          </button>
        </div>
      </div>
      <div className="print-flow px-2">
        <OfferDocument offer={offer} photo={photo} />
      </div>
    </div>
  );
}
