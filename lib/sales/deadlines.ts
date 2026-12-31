/** Works out what is due on a rental and when. Shared between the server and the browser. */
import type { Rental } from "./types";

export type DeadlineKind = "servis" | "registracija" | "gume" | "kasko" | "ugovor";
export type DeadlineLevel = "overdue" | "soon" | "ok";

export interface Deadline {
  kind: DeadlineKind;
  label: string;
  /** What has to be done, e.g. "Staviti zimske gume". */
  action: string;
  dueDate: string | null;
  daysLeft: number | null;
  /** Service only: kilometres left until the interval runs out. */
  kmLeft: number | null;
  level: DeadlineLevel;
}

/** A deadline counts as close this many days, or this many kilometres, ahead. */
export const SOON_DAYS = 60;
export const SOON_KM = 2000;

const DAY_MS = 86_400_000;
const toUtc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

/** Adds calendar months; a start on the 31st does not spill past a shorter month. */
export function addMonths(start: string, months: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, d));
  if (end.getUTCDate() !== d) end.setUTCDate(0);
  return end.toISOString().slice(0, 10);
}

function level(daysLeft: number | null, kmLeft: number | null): DeadlineLevel {
  if ((daysLeft != null && daysLeft < 0) || (kmLeft != null && kmLeft <= 0)) return "overdue";
  if ((daysLeft != null && daysLeft <= SOON_DAYS) || (kmLeft != null && kmLeft <= SOON_KM)) return "soon";
  return "ok";
}

function dated(kind: DeadlineKind, label: string, action: string, dueDate: string, today: string): Deadline {
  const daysLeft = daysBetween(today, dueDate);
  return { kind, label, action, dueDate, daysLeft, kmLeft: null, level: level(daysLeft, null) };
}

/**
 * Winter tyres are required in Serbia from 1 November to 1 April, so summer tyres have to
 * come off by 1 November and winter tyres are due off from 1 April.
 */
function tireDeadline(r: Rental, today: string): Deadline | null {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (r.tiresOn === "letnje") {
    // January to March still belongs to the season that started last November.
    return dated("gume", "Gume", "Staviti zimske gume", `${month <= 3 ? year - 1 : year}-11-01`, today);
  }
  if (r.tiresOn === "zimske") {
    return dated("gume", "Gume", "Staviti letnje gume", `${month >= 11 ? year + 1 : year}-04-01`, today);
  }
  return null;
}

function serviceDeadline(r: Rental, today: string): Deadline | null {
  // Before the first logged service the interval counts from the start of the rental.
  const from = r.lastServiceDate ?? r.startDate;
  const dueDate = from && r.serviceIntervalMonths ? addMonths(from, r.serviceIntervalMonths) : null;
  const daysLeft = dueDate ? daysBetween(today, dueDate) : null;
  const kmLeft =
    r.serviceIntervalKm && r.lastServiceKm != null && r.currentKm != null
      ? r.lastServiceKm + r.serviceIntervalKm - r.currentKm
      : null;
  if (daysLeft == null && kmLeft == null) return null;
  return { kind: "servis", label: "Servis", action: "Redovan servis", dueDate, daysLeft, kmLeft, level: level(daysLeft, kmLeft) };
}

/** Every deadline that can be worked out from what is filled in on the rental. */
export function rentalDeadlines(r: Rental, today = todayIso()): Deadline[] {
  const list: (Deadline | null)[] = [
    serviceDeadline(r, today),
    r.registrationExpires ? dated("registracija", "Registracija", "Produžiti registraciju", r.registrationExpires, today) : null,
    tireDeadline(r, today),
    r.kaskoExpires ? dated("kasko", "Kasko", "Obnoviti kasko", r.kaskoExpires, today) : null,
    r.endDate ? dated("ugovor", "Kraj ugovora", "Ugovor ističe", r.endDate, today) : null,
  ];
  return list.filter((d): d is Deadline => d !== null);
}

/** Rentals still being looked after: finished and cancelled ones have no deadlines. */
export const isTracked = (r: Rental) => r.status === "aktivan" || r.status === "priprema";

const km = (n: number) => n.toLocaleString("sr-RS");
const days = (n: number) => (Math.abs(n) % 10 === 1 && Math.abs(n) % 100 !== 11 ? `${Math.abs(n)} dan` : `${Math.abs(n)} dana`);

/** "za 12 dana", "kasni 3 dana", "za 1.500 km": the shorter of the date and the kilometres comes first. */
export function deadlineText(d: Deadline): string {
  const parts: string[] = [];
  if (d.daysLeft != null) parts.push(d.daysLeft < 0 ? `kasni ${days(d.daysLeft)}` : d.daysLeft === 0 ? "danas" : `za ${days(d.daysLeft)}`);
  if (d.kmLeft != null) parts.push(d.kmLeft <= 0 ? `prekoračen ${km(-d.kmLeft)} km` : `za ${km(d.kmLeft)} km`);
  return parts.join(" ili ");
}

/** Sort key: overdue first, then by how close the date is. Kilometre-only deadlines follow their level. */
export function urgency(d: Deadline): number {
  const base = d.level === "overdue" ? -100_000 : d.level === "soon" ? 0 : 100_000;
  return base + (d.daysLeft ?? (d.kmLeft != null ? d.kmLeft / 50 : 0));
}
