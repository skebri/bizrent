"use client";

import { useEffect, useRef, useState } from "react";
import type { CarListing, ChatEvent, Offer } from "@/lib/types";
import CarGrid from "./CarGrid";
import OfferCard from "./OfferCard";

type Item =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "cars"; cars: CarListing[]; searchUrl: string; totalFound: number | null }
  | { kind: "offer"; offer: Offer }
  | { kind: "error"; text: string };

const EXAMPLES = [
  "Car Subscription: Škoda Octavia dizel, automatik, od 2020, do 20.000 €, 12 meseci, 3.000 km mesečno, Essential",
  "Treba mi SUV do 25.000 € sa manje od 100.000 km",
  "Lease to Own: VW Passat karavan 2019 ili noviji, 48 meseci, učešće 20%",
];

export default function Chat() {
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

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setInput("");
    setBusy(true);
    setStatus("Razmišljam…");
    setItems((prev) => [...prev, { kind: "user", text: trimmed }]);
    const outgoing = [...apiMessages, { role: "user", content: trimmed }];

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

  function reset() {
    if (busy) return;
    setItems([]);
    setApiMessages([]);
    listingsRef.current.clear();
  }

  return (
    <div className="print-flow flex min-h-0 flex-1 flex-col">
      <div className="print-flow flex-1 overflow-y-auto">
        <div className="print-flow mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
          {items.length === 0 && (
            <div className="no-print rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold">Nova ponuda</h2>
              <p className="mt-1 text-sm text-slate-600">
                Opišite koje vozilo klijent traži. Pronaći ću dostupne oglase, a zatim zajedno biramo period,
                tip najma, period, paket i broj servisa.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    onClick={() => send(example)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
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
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-blue-600 px-4 py-2 text-sm text-white">
                    {item.text}
                  </div>
                </div>
              );
            }
            if (item.kind === "assistant") {
              if (!item.text.trim()) return null;
              return (
                <div key={index} className="no-print flex justify-start">
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-2 text-sm">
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
              return <OfferCard key={index} offer={item.offer} printable={index === lastOfferIndex} />;
            }
            return (
              <div key={index} className="no-print rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {item.text}
              </div>
            );
          })}

          {busy && status && <div className="no-print animate-pulse text-sm text-slate-500">{status}</div>}
          <div ref={bottomRef} />
        </div>
      </div>

      <form
        className="no-print border-t border-slate-200 bg-white"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <div className="mx-auto flex w-full max-w-4xl items-end gap-2 px-4 py-3">
          {items.length > 0 && (
            <button
              type="button"
              onClick={reset}
              disabled={busy}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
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
            className="max-h-40 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none ring-blue-600 focus:ring-2"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
          >
            Pošalji
          </button>
        </div>
      </form>
    </div>
  );
}
