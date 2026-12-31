import { applyWebhookEvent, webhookSecretMatches } from "@/lib/sales/sync";

/** Called by lemlist for every campaign event. lemlist echoes the shared secret in the body. */
export async function POST(req: Request) {
  const event = await req.json().catch(() => null);
  if (!event || typeof event !== "object" || !webhookSecretMatches((event as { secret?: unknown }).secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await applyWebhookEvent(event as Record<string, unknown>);
  } catch (err) {
    console.error("lemlist webhook", err);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true });
}
