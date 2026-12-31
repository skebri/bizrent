/**
 * The Microsoft 365 mailbox the panel writes from, for leads that are not in lemlist:
 * inquiries from the website and emails that arrived directly.
 *
 * It turns on when these are set:
 *   MS_MAIL_TENANT_ID      Directory (tenant) ID
 *   MS_MAIL_CLIENT_ID      App registration with the application permission Mail.Send
 *                          (falls back to AUTH_MICROSOFT_ENTRA_ID_ID, the sign-in app)
 *   MS_MAIL_CLIENT_SECRET  (falls back to AUTH_MICROSOFT_ENTRA_ID_SECRET)
 *   MS_MAIL_SENDER         The mailbox to send from, e.g. the shared sales address
 *
 * Until then the panel opens the seller's own mail program with the text ready.
 * Reading the mailbox (importing inquiries into the panel) is the next step and belongs here too:
 * incoming messages go to `sales_messages` through `addLocalMessage({ fromLead: true, via: "microsoft" })`.
 */
const env = () => ({
  tenant: process.env.MS_MAIL_TENANT_ID,
  clientId: process.env.MS_MAIL_CLIENT_ID || process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
  secret: process.env.MS_MAIL_CLIENT_SECRET || process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
  sender: process.env.MS_MAIL_SENDER,
});

export function mailboxConfigured(): boolean {
  const e = env();
  return Boolean(e.tenant && e.clientId && e.secret && e.sender);
}

export const mailboxAddress = () => env().sender ?? null;

export class MailboxError extends Error {}

async function token(): Promise<string> {
  const e = env();
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(e.tenant!)}/oauth2/v2.0/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: e.clientId!,
      client_secret: e.secret!,
      scope: "https://graph.microsoft.com/.default",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => null)) as { access_token?: string; error_description?: string } | null;
  if (!res.ok || !data?.access_token) {
    throw new MailboxError(`Microsoft nije prihvatio prijavu aplikacije: ${(data?.error_description ?? String(res.status)).slice(0, 200)}`);
  }
  return data.access_token;
}

/** Sends an email from the connected mailbox and keeps a copy in its Sent Items. */
export async function sendFromMailbox(to: string, subject: string, html: string): Promise<void> {
  if (!mailboxConfigured()) throw new MailboxError("Microsoft nalog još nije povezan.");
  const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(env().sender!)}/sendMail`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: { subject, body: { contentType: "HTML", content: html }, toRecipients: [{ emailAddress: { address: to } }] },
      saveToSentItems: true,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new MailboxError(`Microsoft nije poslao mejl (${res.status}): ${text.slice(0, 200)}`);
  }
}
