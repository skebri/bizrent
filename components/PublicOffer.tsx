"use client";

import type { Offer } from "@/lib/types";
import { OfferDocument } from "./OfferCard";

const button = "rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700";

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
      <div className="flex min-h-full items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bizrent-logo.jpg" alt="BIZ RENT" className="mx-auto h-8" />
          <h1 className="mt-6 text-xl font-bold">BizRent ponuda {offer.offerNumber}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {title}
            {offer.clientName ? ` · ${offer.clientName}` : ""}
          </p>
          <a className={`${button} mt-6 inline-block`} href={file.href}>
            Preuzmi ponudu
          </a>
          <p className="mt-3 break-all text-xs text-slate-500">{file.name}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="print-flow min-h-full bg-slate-100 py-4">
      <div className="no-print mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-3">
        <div className="text-sm text-slate-600">
          BizRent ponuda {offer.offerNumber} · {offer.car.brand} {offer.car.model}
        </div>
        <div className="flex gap-2">
          {file && (
            <a className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50" href={file.href} title={file.name}>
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
