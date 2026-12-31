"use client";

import type { CarListing } from "@/lib/types";

const num = (n: number) => n.toLocaleString("sr-RS");

export default function CarGrid({
  cars,
  searchUrl,
  totalFound,
  disabled,
  onPick,
}: {
  cars: CarListing[];
  searchUrl: string;
  totalFound: number | null;
  disabled: boolean;
  onPick: (car: CarListing) => void;
}) {
  if (cars.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        Nema oglasa za ove kriterijume.{" "}
        <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
          Otvori pretragu
        </a>
      </div>
    );
  }
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cars.map((car) => (
          <div key={car.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {car.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={car.imageUrl}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-36 w-full object-cover"
              />
            ) : (
              <div className="flex h-36 items-center justify-center bg-slate-100 text-xs text-slate-400">
                Bez fotografije
              </div>
            )}
            <div className="flex flex-1 flex-col p-3">
              <div className="text-sm font-semibold leading-snug">{car.title}</div>
              <div className="mt-1 text-lg font-bold">
                {car.priceEur != null ? `${num(car.priceEur)} €` : "Cena po dogovoru"}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {[
                  car.year && `${car.year}.`,
                  car.mileageKm != null && `${num(car.mileageKm)} km`,
                  car.fuel,
                  car.powerKw != null && `${car.powerKw} kW`,
                  car.gearbox,
                  car.bodyType,
                  car.city,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                <a
                  href={car.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-700 underline"
                >
                  Oglas
                </a>
                <button
                  disabled={disabled}
                  onClick={() => onPick(car)}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
                >
                  Izaberi
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <a
        href={searchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-block text-xs text-slate-500 underline"
      >
        {totalFound != null ? `Svih ${totalFound} rezultata` : "Svi rezultati"} na polovniautomobili.com
      </a>
    </div>
  );
}
