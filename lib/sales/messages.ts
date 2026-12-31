import { findContactId, getContactMessages, LemlistError, lemlistConfigured, sendEmail, sendLinkedin, type LlMessage, type LlSender } from "./lemlist";
import { mailboxConfigured, sendFromMailbox } from "./mailbox";
import { addLocalMessage, lemlistIds, listLocalMessages, saveContactId, saveLastReply } from "./store";
import type { Lead, LeadMessage, MessageVia, SendRoutes } from "./types";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Message bodies arrive as HTML from any mail client. Only their text is ever shown. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, name) => ENTITIES[name] ?? m)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Cuts the quoted earlier email off a reply, so the lead's own words stand alone. */
export function withoutQuotedThread(text: string): string {
  const lines = text.split("\n");
  const cut = lines.findIndex(
    (line, i) =>
      i > 0 &&
      (/^(On .+ wrote:|Dana .+ (je )?napisa(o|la).*:|.+ је написа(о|ла).*:|-{2,}\s*Original Message\s*-{2,}|_{10,})\s*$/i.test(line.trim()) ||
        /^(From|Od|Šalje|Sent|Poslato):\s.+/i.test(line.trim()) ||
        (line.trim().startsWith(">") && lines.slice(i).every((l) => !l.trim() || l.trim().startsWith(">")))),
  );
  const own = (cut > 0 ? lines.slice(0, cut) : lines).join("\n").trim();
  return own || text;
}

const FROM_LEAD = /(Replied|Received)$/;
const SHOWN = /^(emails|linkedin|whatsapp|sms)(Sent|Replied|ExternalSent|ExternalReceived|MessageSent|InMailSent)$|^(linkedin|whatsapp)Replied$/;

function toMessage(m: LlMessage): LeadMessage | null {
  if (!SHOWN.test(m.type)) return null;
  const fromLead = FROM_LEAD.test(m.type);
  const raw = htmlToText(m.message ?? m.text ?? m.body ?? "");
  const text = (fromLead ? withoutQuotedThread(raw) : raw).slice(0, 8000);
  if (!text) return null;
  return {
    id: m._id,
    fromLead,
    channel: m.type.startsWith("emails") ? "email" : m.type.startsWith("linkedin") ? "linkedin" : "other",
    createdAt: m.createdAt,
    subject: m.subject?.slice(0, 300) ?? null,
    text,
    sender: fromLead ? (m.fromEmail ?? null) : (m.sendUserName ?? m.sendUserEmail ?? null),
    via: "lemlist",
  };
}

export class NoConversationError extends Error {}

async function contactIdFor(leadId: string): Promise<{ contactId: string; lemlistLeadId: string }> {
  const ids = await lemlistIds(leadId);
  if (!ids?.lemlistLeadId || !lemlistConfigured()) throw new NoConversationError("Lead nije povezan sa lemlist-om.");
  let contactId = ids.contactId;
  if (!contactId) {
    contactId = await findContactId(ids.lemlistLeadId);
    if (!contactId) throw new NoConversationError("lemlist nema kontakt za ovaj lead.");
    await saveContactId(leadId, contactId);
  }
  return { contactId, lemlistLeadId: ids.lemlistLeadId };
}

/** Reads the conversation from lemlist, oldest first, and remembers the lead's latest reply. */
export async function loadConversation(leadId: string): Promise<{ messages: LeadMessage[]; raw: LlMessage[]; contactId: string; lemlistLeadId: string }> {
  const ids = await contactIdFor(leadId);
  const raw = await getContactMessages(ids.contactId);
  const messages = raw
    .map(toMessage)
    .filter((m): m is LeadMessage => m !== null)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const lastReply = messages.findLast((m) => m.fromLead);
  await saveLastReply(leadId, lastReply ? { at: lastReply.createdAt, text: lastReply.text } : null);
  return { messages, raw, ...ids };
}

const escapeHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plain text typed in the panel, as a simple HTML email with clickable links. */
export function textToEmailHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => {
      const html = escapeHtml(paragraph)
        .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (url) => `<a href="${url}">${url}</a>`)
        .replace(/\n/g, "<br>");
      return `<p>${html}</p>`;
    })
    .join("");
}

const newestFirst = (raw: LlMessage[]) => [...raw].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** The team mailbox that last wrote to the lead; lemlist can only send from a mailbox it already knows. */
function emailSender(raw: LlMessage[]): LlSender | null {
  const m = newestFirst(raw).find((x) => x.type.startsWith("emails") && x.sendUserId && x.sendUserEmail && x.sendUserMailboxId);
  return m ? { sendUserId: m.sendUserId!, sendUserEmail: m.sendUserEmail!, sendUserMailboxId: m.sendUserMailboxId! } : null;
}

/** The team member whose LinkedIn account talks to the lead, else whoever wrote to them last. */
function linkedinSender(raw: LlMessage[]): string | null {
  const sorted = newestFirst(raw).filter((x) => x.sendUserId);
  return (sorted.find((x) => x.type.startsWith("linkedin")) ?? sorted[0])?.sendUserId ?? null;
}

function routesFor(lead: Lead, raw: LlMessage[] | null): SendRoutes {
  const microsoftReady = mailboxConfigured();
  const viaLemlist = raw && emailSender(raw);
  return {
    email: viaLemlist ? "lemlist" : lead.email ? (microsoftReady ? "microsoft" : "mailto") : null,
    linkedin: Boolean(raw && linkedinSender(raw) && (lead.linkedinUrl || raw.some((m) => m.type.startsWith("linkedin")))),
    lemlist: Boolean(lead.lemlistLeadId && lemlistConfigured()),
    microsoftReady,
  };
}

type Remote = Awaited<ReturnType<typeof loadConversation>>;

/** Everything said with the lead, from lemlist and from the panel's own record, and the ways to answer. */
export async function conversationFor(lead: Lead): Promise<{ messages: LeadMessage[]; note: string | null; routes: SendRoutes; remote: Remote | null }> {
  let remote: Remote | null = null;
  let note: string | null = null;
  if (lead.lemlistLeadId) {
    try {
      remote = await loadConversation(lead.id);
    } catch (err) {
      if (!(err instanceof NoConversationError || err instanceof LemlistError)) throw err;
      note = err.message;
    }
  }
  const local = await listLocalMessages(lead.id);
  const messages = [...(remote?.messages ?? []), ...local].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { messages, note: messages.length ? null : note, routes: routesFor(lead, remote?.raw ?? null), remote };
}

export interface Outgoing {
  channel: "email" | "linkedin";
  text: string;
  subject: string;
  author: string;
  /** True when the seller sent it from their own mail program and the panel only keeps the record. */
  manual?: boolean;
}

/**
 * Sends the text to the lead by the route that fits them: lemlist for leads it knows,
 * the connected Microsoft mailbox for website and direct-email leads.
 */
export async function sendToLead(lead: Lead, out: Outgoing): Promise<MessageVia> {
  if (out.manual) {
    await addLocalMessage({ leadId: lead.id, channel: out.channel, via: "rucno", subject: out.subject, body: out.text, author: out.author });
    return "rucno";
  }
  const { routes, remote } = await conversationFor(lead);
  if (out.channel === "linkedin") {
    const sendUserId = remote && linkedinSender(remote.raw);
    if (!routes.linkedin || !remote || !sendUserId) throw new NoConversationError("Za ovog leada nema LinkedIn naloga u lemlist-u sa kog bi se poslalo.");
    await sendLinkedin(sendUserId, { contactId: remote.contactId, leadId: remote.lemlistLeadId }, out.text.trim());
    return "lemlist";
  }
  if (routes.email === "lemlist" && remote) {
    const newest = newestFirst(remote.raw).find((m) => m.type.startsWith("emails"));
    // Replying to the newest email keeps the offer in the thread the lead already knows.
    await sendEmail(
      emailSender(remote.raw)!,
      { contactId: remote.contactId, leadId: remote.lemlistLeadId },
      { html: textToEmailHtml(out.text), subject: newest ? undefined : out.subject, replyToActivityId: newest?._id },
    );
    return "lemlist";
  }
  if (routes.email === "microsoft" && lead.email) {
    await sendFromMailbox(lead.email, out.subject, textToEmailHtml(out.text));
    await addLocalMessage({ leadId: lead.id, via: "microsoft", subject: out.subject, body: out.text, author: out.author });
    return "microsoft";
  }
  throw new NoConversationError(
    lead.email ? "Nema povezanog naloga sa kog bi se poslalo. Otvorite mejl u svom programu." : "Lead nema email adresu.",
  );
}
