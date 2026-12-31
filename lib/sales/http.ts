import { requireEmployee } from "@/auth";
import { DatabaseNotConfiguredError } from "./db";

export class BadRequest extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Runs a sales API handler for a signed-in employee and turns known failures into JSON errors. */
export async function salesApi(handler: () => Promise<unknown>): Promise<Response> {
  if (!(await requireEmployee())) return Response.json({ error: "Niste prijavljeni." }, { status: 401 });
  try {
    const result = await handler();
    if (result === null) return Response.json({ error: "Nije pronađeno." }, { status: 404 });
    return Response.json(result ?? { ok: true });
  } catch (err) {
    if (err instanceof BadRequest) return Response.json({ error: err.message }, { status: 400 });
    if (err instanceof DatabaseNotConfiguredError) {
      return Response.json({ error: err.message, code: "no_database" }, { status: 503 });
    }
    console.error("sales api", err);
    return Response.json({ error: "Greška na serveru. Pokušajte ponovo." }, { status: 500 });
  }
}

export async function jsonBody(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequest("Neispravan zahtev.");
  return body as Record<string, unknown>;
}

/** Trimmed, length-bounded text; undefined when the field was not sent. */
export function text(v: unknown, max = 300): string | undefined {
  if (v === undefined) return undefined;
  if (v === null) return "";
  if (typeof v !== "string") throw new BadRequest("Neispravna vrednost polja.");
  return v.trim().slice(0, max);
}

export function numberOrNull(v: unknown, max = 100_000_000): number | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > max) throw new BadRequest("Neispravan broj.");
  return n;
}

export function dateOrNull(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
    throw new BadRequest("Neispravan datum.");
  }
  return v;
}

export function emailOrNull(v: unknown): string | null | undefined {
  const value = text(v, 200);
  if (value === undefined) return undefined;
  if (!value) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new BadRequest("Neispravna email adresa.");
  return value.toLowerCase();
}
