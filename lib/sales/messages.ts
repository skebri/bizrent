import { findContactId, getContactMessages, lemlistConfigured, sendEmail, type LlMessage, type LlSender } from "./lemlist";
import { lemlistIds, saveContactId, saveLastReply } from "./store";
import type { LeadMessage } from "./types";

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

/** Sends the text to the lead through lemlist, from the mailbox that last wrote to them. */
export async function sendToLead(leadId: string, text: string, subject: string): Promise<void> {
  const { raw, contactId, lemlistLeadId } = await loadConversation(leadId);
  const emails = raw.filter((m) => m.type.startsWith("emails")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const lastSent = emails.find((m) => m.sendUserId && m.sendUserEmail && m.sendUserMailboxId);
  if (!lastSent) {
    throw new NoConversationError("U lemlist-u nema ranijeg mejla ovom leadu, pa nema naloga sa kog bi se poslalo. Pošaljite prvi mejl iz lemlist-a.");
  }
  const sender: LlSender = {
    sendUserId: lastSent.sendUserId!,
    sendUserEmail: lastSent.sendUserEmail!,
    sendUserMailboxId: lastSent.sendUserMailboxId!,
  };
  // Replying to the newest email keeps the offer in the thread the lead already knows.
  await sendEmail(sender, { contactId, leadId: lemlistLeadId }, { html: textToEmailHtml(text), subject: emails[0] ? undefined : subject, replyToActivityId: emails[0]?._id });
}
