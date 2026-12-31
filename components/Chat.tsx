"use client";

import { photoFromDocument } from "@/lib/doc-photo";
import { useEffect, useRef, useState } from "react";
import type { CarListing, ChatEvent, ChatOption, Offer } from "@/lib/types";
import CarGrid from "./CarGrid";
import OfferCard from "./OfferCard";
import { buttonClass } from "@/components/ui";

type Item =
  | { kind: "user"; text: string; files?: string[] }
  | { kind: "assistant"; text: string }
  | { kind: "cars"; cars: CarListing[]; searchUrl: string; totalFound: number | null }
  | { kind: "offer"; offer: Offer }
  | { kind: "options"; question: string; options: ChatOption[] }
  | { kind: "error"; text: string };

const EXAMPLES = [
  "Car Subscription: Škoda Octavia dizel, automatik, od 2020, do 20.000 €, 12 meseci, 3.000 km mesečno, Essential",
  "Treba mi SUV do 25.000 € sa manje od 100.000 km",
  "Lease to Own: VW Passat karavan 2019 ili noviji, 48 meseci, učešće 20%",
];

interface Attachment {
  name: string;
  /** Content block sent to the chat API. Word files are converted to text on the server. */
  block: Record<string, unknown>;
  bytes: number;
}

/** Vercel caps a request at 4.5 MB and the conversation is re-sent on every turn, so uploads share one budget. */
const UPLOAD_BUDGET_BYTES = 2_800_000;
const ACCEPT = ".pdf,.docx,.txt,.csv,image/jpeg,image/png,image/webp";

const toBase64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** Photos and scans are scaled down in the browser so they fit in the upload budget. */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

async function readAttachment(file: File): Promise<Attachment> {
  const name = file.name.slice(0, 120);
  const ext = name.toLowerCase().split(".").pop();
  if (file.type.startsWith("image/")) {
    const data = await shrinkImage(file);
    return { name, bytes: data.length, block: { type: "image", source: { type: "base64", media_type: "image/jpeg", data } } };
  }
  if (file.type === "application/pdf" || ext === "pdf") {
    const data = toBase64(await file.arrayBuffer());
    return {
      name,
      bytes: data.length,
      block: { type: "document", source: { type: "base64", media_type: "application/pdf", data }, title: name },
    };
  }
  if (ext === "docx") {
    const data = toBase64(await file.arrayBuffer());
    return { name, bytes: data.length, block: { type: "docx_upload", name, data } };
  }
  if (ext === "txt" || ext === "csv") {
    const text = (await file.text()).slice(0, 60_000);
    return { name, bytes: text.length, block: { type: "text", text: `Sadržaj priloženog dokumenta "${name}":\n\n${text}` } };
  }
  throw new Error("type");
}

export interface ChatLead {
  id: string;
  name: string;
  company: string;
  /** The lead's latest reply, shown to the employee and given to the assistant as context. */
  lastReply: string | null;
}

export default function Chat({ lead }: { lead?: ChatLead | null }) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  // The vehicle photo found in an uploaded quote, used when the offer's car has no listing photo.
  const [docPhoto, setDocPhoto] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [apiMessages, setApiMessages] = useState<unknown[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const listingsRef = useRef<Map<string, CarListing>>(new Map());
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, status]);

  const lastOfferIndex = items.findLastIndex((i) => i.kind === "offer");
  const lastOptionsIndex = items.findLastIndex((i) => i.kind === "options");

  // Offers that can be saved together for the lead: finished ones, the newest version of each vehicle and terms.
  const photosRef = useRef<Map<number, string | null>>(new Map());
  const batch = (() => {
    const latest = new Map<string, { index: number; offer: Offer }>();
    items.forEach((item, index) => {
      if (item.kind !== "offer" || item.offer.isDraft) return;
      const o = item.offer;
      latest.set(`${o.car.brand}|${o.car.model}|${o.productTitle}|${o.termMonths}|${o.packageName}`, { index, offer: o });
    });
    return [...latest.values()];
  })();
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState<"idle" | "busy" | "error">("idle");
  const chosen = batch.filter((b) => !skipped.has(b.index));

  async function saveAll() {
    if (!lead || chosen.length === 0) return;
    setSaving("busy");
    try {
      const ids: string[] = [];
      for (const { index, offer } of chosen) {
        const res = await fetch(`/api/sales/leads/${lead.id}/offers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ offer, photo: photosRef.current.get(index) ?? null }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        ids.push(((await res.json()) as { offer: { id: string } }).offer.id);
      }
      window.location.assign(`/sales?lead=${lead.id}&offer=${ids.join(",")}`);
    } catch {
      setSaving("error");
    }
  }

  // Opened from a lead who wrote something: the assistant reads it and proposes the offers, without waiting to be asked.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !lead?.lastReply) return;
    started.current = true;
    void send("Pročitaj poruku leada, reci ukratko šta traži i ponudi mi dugmad sa ponudama koje možemo da napravimo.", true);
    // Runs once, when the page opens for this lead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(text: string, silent = false) {
    const files = attachments;
    const trimmed = text.trim() || (files.length > 0 ? "Priložio sam dokumente za ponudu." : "");
    if (!trimmed || busy) return;
    setInput("");
    setAttachments([]);
    setUploadError("");
    setUploadedBytes((n) => n + files.reduce((sum, f) => sum + f.bytes, 0));
    setBusy(true);
    setStatus("Razmišljam…");
    if (!silent) setItems((prev) => [...prev, { kind: "user", text: trimmed, files: files.map((f) => f.name) }]);
    // The assistant learns who the offer is for from the first message; the employee sees only what they typed.
    const leadContext =
      lead && apiMessages.length === 0
        ? `Ponuda se pravi za leada iz prodajnog panela. Klijent na ponudi: ${lead.company || lead.name}` +
          (lead.company && lead.name ? ` (kontakt: ${lead.name})` : "") +
          "." +
          (lead.lastReply ? `\nPoruka koju je lead poslao:\n"""\n${lead.lastReply.slice(0, 3000)}\n"""` : "") +
          "\n\nZahtev zaposlenog:\n"
        : "";
    const content =
      files.length === 0
        ? leadContext + trimmed
        : [
            ...files.flatMap((f) => [{ type: "text", text: `Priložen dokument: ${f.name}` }, f.block]),
            { type: "text", text: leadContext + trimmed },
          ];
    const outgoing = [...apiMessages, { role: "user", content }];

    const appendText = (delta: string) =>
      setItems((prev) => {
        const last = prev[prev.length - 1];
        if (last?.kind === "assistant") {
          return [...prev.slice(0, -1), { kind: "assistant", text: last.text + delta }];
        }
        if (!delta.trim()) return prev;
        return [...prev, { kind: "assistant", text: delta }];
      });

    const handle = (event: ChatEvent) => {
      switch (event.type) {
        case "text":
          if (event.delta.trim()) setStatus("");
          appendText(event.delta);
          break;
        case "status":
          setStatus(event.text);
          break;
        case "cars":
          for (const car of event.cars) listingsRef.current.set(car.id, car);
          setItems((prev) => [...prev, { kind: "cars", cars: event.cars, searchUrl: event.searchUrl, totalFound: event.totalFound }]);
          setStatus("Razmišljam…");
          break;
        case "offer":
          setItems((prev) => [...prev, { kind: "offer", offer: event.offer }]);
          setStatus("Razmišljam…");
          break;
        case "options":
          setItems((prev) => [...prev, { kind: "options", question: event.question, options: event.options }]);
          setStatus("");
          break;
        case "error":
          setItems((prev) => [...prev, { kind: "error", text: event.message }]);
          break;
        case "done":
          setApiMessages(event.messages);
          break;
      }
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: outgoing, listings: [...listingsRef.current.values()] }),
      });
      if (res.status === 401) {
        window.location.assign("/login");
        return;
      }
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) if (line) handle(JSON.parse(line) as ChatEvent);
      }
      if (buffer) handle(JSON.parse(buffer) as ChatEvent);
    } catch {
      setItems((prev) => [...prev, { kind: "error", text: "Veza je prekinuta. Pokušajte ponovo." }]);
    } finally {
      setBusy(false);
      setStatus("");
    }
  }

  function pick(car: CarListing) {
    send(
      `Biram ovo vozilo: ${car.title}` +
        (car.priceEur != null ? `, ${car.priceEur} €` : "") +
        (car.year ? `, ${car.year}. godište` : "") +
        ` (oglas ${car.id})`,
    );
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    setUploadError("");
    let used = uploadedBytes + attachments.reduce((sum, f) => sum + f.bytes, 0);
    const added: Attachment[] = [];
    for (const file of [...list].slice(0, 6)) {
      try {
        const attachment = await readAttachment(file);
        if (used + attachment.bytes > UPLOAD_BUDGET_BYTES) {
          setUploadError(`„${file.name}" je prevelik. Svi dokumenti u jednom razgovoru zajedno mogu imati oko 2 MB.`);
          continue;
        }
        used += attachment.bytes;
        added.push(attachment);
        void photoFromDocument(file).then((photo) => photo && setDocPhoto(photo));
      } catch {
        setUploadError(`„${file.name}" nije podržan. Podržani su PDF, Word (.docx), slike i tekst.`);
      }
    }
    setAttachments((prev) => [...prev, ...added]);
    if (fileRef.current) fileRef.current.value = "";
  }

  function reset() {
    if (busy) return;
    setAttachments([]);
    setUploadedBytes(0);
    setUploadError("");
    setDocPhoto(null);
    setItems([]);
    setSkipped(new Set());
    photosRef.current.clear();
    setApiMessages([]);
    listingsRef.current.clear();
  }

  return (
    <div className="print-flow flex min-h-0 flex-1 flex-col">
      <div className="print-flow flex-1 overflow-y-auto">
        <div className="print-flow mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
          {lead && (
            <div className="no-print rounded-2xl border border-accent/40 bg-mint p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  Ponuda za leada: <b>{lead.name}</b>
                  {lead.company && lead.company !== lead.name && <> · {lead.company}</>}
                </div>
                <a href={`/sales?lead=${lead.id}`} className="font-semibold text-link hover:underline">
                  Nazad na lead
                </a>
              </div>
              {lead.lastReply && (
                <blockquote className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap border-l-2 border-accent/40 pl-3 text-ink">
                  {lead.lastReply}
                </blockquote>
              )}
            </div>
          )}

          {items.length === 0 && !(lead?.lastReply && busy) && (
            <div className="no-print rounded-card border border-card-line bg-white p-6">
              <h2 className="text-xl font-medium tracking-tight">Nova ponuda</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Opišite koje vozilo klijent traži. Pronaći ću dostupne oglase, a zatim zajedno biramo tip najma,
                period, paket i broj servisa. Možete i da priložite dokument (ponudu dilera, kaska, finansijske kuće,
                hotela za gume): iz njega uzimam samo podatke o vozilu i iznose, a podaci tih firmi ne ulaze u ponudu.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    onClick={() => send(example)}
                    className="rounded-tile border border-card-line px-3.5 py-2.5 text-left text-sm text-ink transition-colors hover:border-ink/30 hover:bg-surface"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          )}

          {items.map((item, index) => {
            if (item.kind === "user") {
              return (
                <div key={index} className="no-print flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-panel-2 px-4 py-2.5 text-sm text-white">
                    {item.files && item.files.length > 0 && (
                      <div className="mb-1 flex flex-col gap-0.5 text-xs text-panel-text">
                        {item.files.map((f, i) => (
                          <span key={i}>📎 {f}</span>
                        ))}
                      </div>
                    )}
                    {item.text}
                  </div>
                </div>
              );
            }
            if (item.kind === "assistant") {
              if (!item.text.trim()) return null;
              return (
                <div key={index} className="no-print flex justify-start">
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-md border border-card-line bg-white px-4 py-2.5 text-sm text-ink">
                    {item.text.trim()}
                  </div>
                </div>
              );
            }
            if (item.kind === "cars") {
              return (
                <div key={index} className="no-print">
                  <CarGrid cars={item.cars} searchUrl={item.searchUrl} totalFound={item.totalFound} disabled={busy} onPick={pick} />
                </div>
              );
            }
            if (item.kind === "offer") {
              return (
                <OfferCard
                  key={index}
                  offer={item.offer}
                  printable={index === lastOfferIndex}
                  leadId={lead?.id}
                  leadName={lead?.name}
                  documentPhoto={docPhoto}
                  onPhoto={(photo) => photosRef.current.set(index, photo)}
                />
              );
            }
            if (item.kind === "options") {
              // Only the newest set of buttons is live; older ones stay as a record of what was offered.
              const live = index === lastOptionsIndex && index === items.length - 1 && !busy;
              return (
                <div key={index} className="no-print rounded-card border border-card-line bg-white p-4">
                  {item.question && <div className="mb-3 text-sm font-semibold text-ink">{item.question}</div>}
                  <div className="flex flex-wrap gap-2">
                    {item.options.map((option, i) => (
                      <button
                        key={i}
                        disabled={!live}
                        title={option.message}
                        onClick={() => send(option.message)}
                        className={`${buttonClass(i === 0 ? "primary" : "secondary")} text-left disabled:opacity-50`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  {live && <div className="mt-2 text-xs text-ink-muted">Ili napišite svojim rečima šta treba.</div>}
                </div>
              );
            }
            return (
              <div key={index} className="no-print rounded-tile bg-danger-soft p-3 text-sm text-danger">
                {item.text}
              </div>
            );
          })}

          {lead && batch.length > 1 && !busy && (
            <div className="no-print rounded-card border border-accent/40 bg-mint p-4">
              <div className="text-sm font-semibold text-ink">Ponude za {lead.name}</div>
              <ul className="mt-2 space-y-1.5">
                {batch.map(({ index, offer }) => (
                  <li key={index}>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                      <input
                        type="checkbox"
                        checked={!skipped.has(index)}
                        onChange={(e) =>
                          setSkipped((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.delete(index);
                            else next.add(index);
                            return next;
                          })
                        }
                      />
                      <span>
                        <b>
                          {offer.car.brand} {offer.car.model}
                        </b>{" "}
                        · {offer.productTitle} · {offer.termMonths} mes · {offer.monthlyRateEur} € {offer.rateSuffix}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button className={buttonClass("primary")} disabled={saving === "busy" || chosen.length === 0} onClick={saveAll}>
                  {saving === "busy" ? "Čuvam…" : `Sačuvaj ${chosen.length === batch.length ? "sve" : "izabrane"} (${chosen.length}) i pošalji u jednom mejlu`}
                </button>
                {saving === "error" && <span className="text-sm text-danger">Ponude nisu sačuvane. Pokušajte ponovo.</span>}
              </div>
            </div>
          )}

          {busy && status && <div className="no-print animate-pulse text-sm text-ink-muted">{status}</div>}
          <div ref={bottomRef} />
        </div>
      </div>

      <form
        className="no-print border-t border-line bg-white"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        {(attachments.length > 0 || uploadError) && (
          <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-2 px-4 pt-3 text-xs">
            {attachments.map((f, i) => (
              <span key={i} className="flex items-center gap-1 rounded-full bg-chip px-3 py-1 text-ink">
                📎 {f.name}
                <button
                  type="button"
                  aria-label={`Ukloni ${f.name}`}
                  onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                  className="ml-1 text-ink-muted hover:text-danger"
                >
                  ✕
                </button>
              </span>
            ))}
            {uploadError && <span className="text-danger">{uploadError}</span>}
          </div>
        )}
        <div className="mx-auto flex w-full max-w-4xl items-end gap-2 px-4 py-3">
          <input ref={fileRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => addFiles(e.target.files)} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            title="Dodaj dokument (ponuda dilera, kasko, finansiranje, hotel za gume…)"
            aria-label="Dodaj dokument"
            className={`${buttonClass("secondary")} shrink-0 max-sm:px-3.5`}
          >
            📎<span className="max-sm:hidden"> Dokument</span>
          </button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={reset}
              disabled={busy}
              className={`${buttonClass("secondary")} shrink-0 max-sm:px-3.5`}
            >
              Nova
            </button>
          )}
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="Npr. Škoda Octavia dizel, od 2020, do 20.000 €"
            className="max-h-40 min-h-[44px] min-w-0 flex-1 resize-none rounded-box border border-line bg-field px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-navy focus:bg-white focus:ring-2 focus:ring-navy/15"
          />
          <button
            type="submit"
            disabled={busy || (!input.trim() && attachments.length === 0)}
            className={`${buttonClass("primary")} shrink-0 max-sm:px-4`}
          >
            Pošalji
          </button>
        </div>
      </form>
    </div>
  );
}
