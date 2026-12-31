"use client";

import { useEffect, type ReactNode } from "react";
import { DD_STATUSES, PERSON_KINDS } from "@/lib/sales/types";

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error ?? "Greška. Pokušajte ponovo.") as Error & { code?: string };
    err.code = data?.code;
    throw err;
  }
  return data as T;
}

export const eur = (n: number | null | undefined) =>
  n == null ? "" : n.toLocaleString("sr-RS", { maximumFractionDigits: 2 }) + " €";

export const fmtDate = (v: string | null | undefined) => {
  if (!v) return "";
  const [y, m, d] = v.slice(0, 10).split("-");
  return `${d}.${m}.${y}.`;
};

export const fmtDateTime = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString("sr-RS", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

const TONES: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-blue-100 text-blue-800",
  amber: "bg-amber-100 text-amber-800",
  violet: "bg-violet-100 text-violet-800",
  orange: "bg-orange-100 text-orange-800",
  green: "bg-green-100 text-green-800",
  red: "bg-red-100 text-red-800",
};

export function Badge({ tone = "slate", children }: { tone?: string; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${TONES[tone] ?? TONES.slate}`}>
      {children}
    </span>
  );
}

export const controlClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none ring-blue-600 focus:ring-2";
export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none ring-blue-600 focus:ring-2";
export const primaryButton =
  "rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50";
export const secondaryButton =
  "rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50";
export const dangerButton = "rounded-lg px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50";

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  wide,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  wide?: boolean;
  placeholder?: string;
}) {
  return (
    <Field label={label} wide={wide}>
      <input
        className={inputClass}
        type={type}
        value={value}
        placeholder={placeholder}
        inputMode={type === "number" ? "decimal" : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  wide,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly { id: T; label: string }[];
  wide?: boolean;
}) {
  return (
    <Field label={label} wide={wide}>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function NotesField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Beleške" wide>
      <textarea className={inputClass} rows={4} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Side panel for viewing and editing one record. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-label={title} className="flex h-full w-full max-w-xl flex-col bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Zatvori" className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100">
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </aside>
    </div>
  );
}

export function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{text}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">{children}</div>;
}

export const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
export const td = "px-3 py-2.5 align-top text-sm";
export const tableWrap = "overflow-x-auto rounded-xl border border-slate-200 bg-white";
export const rowClass = "cursor-pointer border-t border-slate-100 hover:bg-slate-50";

/** Text colour for a deadline: red when overdue, amber when close. */
export const LEVEL_TEXT: Record<string, string> = {
  overdue: "text-red-700 font-semibold",
  soon: "text-amber-700 font-semibold",
  ok: "text-slate-700",
};
export const LEVEL_TONE: Record<string, string> = { overdue: "red", soon: "amber", ok: "slate" };

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-1 mt-3 border-t border-slate-200 pt-4 text-sm font-bold sm:col-span-2">{children}</h3>;
}

/** Whether the due diligence on a lead is done. Shown wherever a lead or its conversation appears. */
export function DdBadge({ status }: { status: string | null | undefined }) {
  const dd = DD_STATUSES.find((d) => d.id === status) ?? DD_STATUSES[0];
  return <Badge tone={dd.tone}>{dd.label}</Badge>;
}

export function KindBadge({ kind }: { kind: string | null | undefined }) {
  const k = PERSON_KINDS.find((x) => x.id === kind);
  return k ? <Badge tone={k.tone}>{k.short}</Badge> : null;
}
