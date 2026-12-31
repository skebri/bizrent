"use client";

import { buttonClass } from "@/components/ui";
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
      <div className="rounded-box border border-card-line bg-white p-4 text-sm text-ink-muted">
        Nema oglasa za ove kriterijume.{" "}
        <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="text-link underline">
          Otvori pretragu
        </a>
      </div>
    );
  }
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cars.map((car) => (
          <div key={car.id} className="flex flex-col overflow-hidden rounded-box border border-card-line bg-white transition-[border-color,box-shadow] duration-300 hover:border-ink/30 hover:shadow-card">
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
              <div className="flex h-36 items-center justify-center bg-surface text-xs text-ink-muted">
                Bez fotografije
              </div>
            )}
            <div className="flex flex-1 flex-col p-3">
              <div className="text-sm font-semibold leading-snug">{car.title}</div>
              <div className="mt-1 text-xl font-medium tracking-tight">
                {car.priceEur != null ? `${num(car.priceEur)} €` : "Cena po dogovoru"}
              </div>
              <div className="mt-1 text-xs text-ink-muted">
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
                  className="text-xs text-link underline"
                >
                  Oglas
                </a>
                <button
                  disabled={disabled}
                  onClick={() => onPick(car)}
                  className={buttonClass("primary", "sm")}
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
        className="mt-2 inline-block text-xs text-ink-muted underline"
      >
        {totalFound != null ? `Svih ${totalFound} rezultata` : "Svi rezultati"} na polovniautomobili.com
      </a>
    </div>
  );
}
