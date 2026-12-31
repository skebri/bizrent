import { BadRequest } from "./http";
import { DD_CHECKS, isDdStatus, isPersonKind, type Lead, type PersonKind } from "./types";
import type { LeadPatch } from "./store";

/**
 * Due diligence on a lead.
 *
 * Today the result is entered by hand in the lead. The Checkpoint integration plugs in here:
 * once CHECKPOINT_API_KEY (and CHECKPOINT_API_BASE) are set, `requestCheckpointReport` should send the
 * lead's identifiers to Checkpoint and return its outcome, which is stored through the same fields with
 * ddSource "checkpoint". Nothing else in the panel needs to change for that.
 */
export function checkpointConfigured(): boolean {
  return Boolean(process.env.CHECKPOINT_API_KEY);
}

export interface CheckpointReport {
  status: "prosao" | "nije_prosao" | "u_toku";
  reference: string;
  /** Ids from DD_CHECKS that the report covers and that passed. */
  passedChecks: string[];
  note: string;
}

/** Placeholder for the Checkpoint call. It is not connected yet, so it always says so. */
export async function requestCheckpointReport(lead: Lead): Promise<CheckpointReport> {
  void lead;
  throw new BadRequest(
    checkpointConfigured()
      ? "Checkpoint ključ je podešen, ali povezivanje još nije napravljeno. Upišite rezultat provere ručno."
      : "Checkpoint još nije povezan. Upišite rezultat provere ručno.",
  );
}

/** Turns the due diligence fields of a request into a patch. A final status records who decided and when. */
export function ddPatch(body: Record<string, unknown>, kind: PersonKind, before: Lead | null, author: string): LeadPatch {
  const patch: LeadPatch = {};
  if (body.ddChecks !== undefined) {
    if (!Array.isArray(body.ddChecks)) throw new BadRequest("Neispravna lista provera.");
    const allowed = new Set(DD_CHECKS[kind].map((c) => c.id));
    patch.ddChecks = JSON.stringify(Object.fromEntries(body.ddChecks.filter((id) => typeof id === "string" && allowed.has(id)).map((id) => [id, true])));
  }
  if (body.ddNote !== undefined) patch.ddNote = String(body.ddNote ?? "").trim().slice(0, 3000);
  if (body.ddReference !== undefined) patch.ddReference = String(body.ddReference ?? "").trim().slice(0, 120);
  if (body.ddStatus !== undefined) {
    if (!isDdStatus(body.ddStatus)) throw new BadRequest("Nepoznat status provere.");
    if (body.ddStatus !== before?.ddStatus) {
      patch.ddStatus = body.ddStatus;
      patch.ddSource = "rucno";
      const final = body.ddStatus === "prosao" || body.ddStatus === "nije_prosao";
      patch.ddCheckedAt = final ? new Date().toISOString() : null;
      patch.ddCheckedBy = final ? author : "";
    }
  }
  // A check done on a person says nothing about a company, and the other way round.
  if (before && kind !== before.personKind) {
    if (patch.ddChecks === undefined) patch.ddChecks = "{}";
    if (patch.ddStatus === undefined && before.ddStatus !== "nije_uradjen") {
      Object.assign(patch, { ddStatus: "nije_uradjen", ddSource: "rucno", ddCheckedAt: null, ddCheckedBy: "" });
    }
  }
  return patch;
}

export function personKindOf(body: Record<string, unknown>, fallbackCompany: string): PersonKind {
  return isPersonKind(body.personKind) ? body.personKind : fallbackCompany ? "pravno" : "fizicko";
}
