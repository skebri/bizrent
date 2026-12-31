import { BadRequest, dateOrNull, numberOrNull, text } from "./http";
import type { RentalPatch } from "./store";
import { isRentalStatus, isRentalType, isTireSet } from "./types";

/** Validates the rental fields sent by the browser. Fields that were not sent stay undefined. */
export function rentalPatch(body: Record<string, unknown>): RentalPatch {
  const patch: RentalPatch = {
    vehicle: text(body.vehicle),
    plate: text(body.plate, 20),
    vin: text(body.vin, 40),
    startDate: dateOrNull(body.startDate),
    endDate: dateOrNull(body.endDate),
    termMonths: numberOrNull(body.termMonths, 240),
    monthlyRateEur: numberOrNull(body.monthlyRateEur),
    depositEur: numberOrNull(body.depositEur),
    contractedKm: numberOrNull(body.contractedKm),
    packageName: text(body.packageName, 120),
    offerNumber: text(body.offerNumber, 40),
    contractNumber: text(body.contractNumber, 40),
    notes: text(body.notes, 5000),
    currentKm: numberOrNull(body.currentKm, 5_000_000),
    registrationExpires: dateOrNull(body.registrationExpires),
    kaskoExpires: dateOrNull(body.kaskoExpires),
    servicePlace: text(body.servicePlace),
    serviceIntervalKm: numberOrNull(body.serviceIntervalKm, 500_000),
    serviceIntervalMonths: numberOrNull(body.serviceIntervalMonths, 120),
    lastServiceDate: dateOrNull(body.lastServiceDate),
    lastServiceKm: numberOrNull(body.lastServiceKm, 5_000_000),
    tirePlace: text(body.tirePlace),
    tireHotel: text(body.tireHotel),
    tireStored: text(body.tireStored, 500),
  };
  for (const key of ["currentKm", "serviceIntervalKm", "serviceIntervalMonths", "lastServiceKm"] as const) {
    if (typeof patch[key] === "number") patch[key] = Math.round(patch[key] as number);
  }
  if (body.tiresOn !== undefined) {
    if (!isTireSet(body.tiresOn)) throw new BadRequest("Nepoznata vrsta guma.");
    patch.tiresOn = body.tiresOn;
  }
  if (typeof patch.termMonths === "number") patch.termMonths = Math.round(patch.termMonths);
  if (typeof patch.contractedKm === "number") patch.contractedKm = Math.round(patch.contractedKm);
  if (body.rentalType !== undefined) {
    if (!isRentalType(body.rentalType)) throw new BadRequest("Nepoznata vrsta najma.");
    patch.rentalType = body.rentalType;
  }
  if (body.status !== undefined) {
    if (!isRentalStatus(body.status)) throw new BadRequest("Nepoznat status najma.");
    patch.status = body.status;
  }
  if (typeof patch.startDate === "string" && typeof patch.endDate === "string" && patch.endDate < patch.startDate) {
    throw new BadRequest("Kraj najma je pre početka.");
  }
  return patch;
}
