/**
 * Shared, brand-styled building blocks. Colors, radii and the font come from the
 * tokens in app/globals.css (taken from bizrent.rs); do not use raw colors here.
 */
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ---------- Logo ---------- */

/** BizRent wordmark. `onDark` renders it white for navy surfaces. Pass a height class to resize; the default is h-5. */
export function Logo({ onDark, className }: { onDark?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static SVG, no optimization needed
    <img
      src="/bizrent-logo.svg"
      alt="BizRent"
      width={1650}
      height={204}
      className={cx("w-auto", onDark && "brightness-0 invert", className ?? "h-5")}
    />
  );
}

/* ---------- Buttons ---------- */

type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";
type ButtonSize = "md" | "sm";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-full border font-brand font-semibold transition-[background-color,border-color,color,scale] duration-300 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link disabled:pointer-events-none disabled:opacity-60";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "border-panel-2 bg-panel-2 text-white hover:bg-panel",
  accent: "border-green bg-green text-green-ink hover:bg-accent hover:border-accent",
  secondary: "border-line bg-white text-ink hover:border-ink/30 hover:bg-surface",
  ghost: "border-transparent bg-transparent text-navy hover:bg-surface",
  danger: "border-transparent bg-transparent text-danger hover:bg-danger-soft",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  md: "min-h-11 px-6 py-2 text-[0.9375rem]",
  sm: "min-h-9 px-4 py-1.5 text-sm",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return cx(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size]);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button className={cx(buttonClass(variant, size), className)} {...rest} />;
}

/* ---------- Form controls ---------- */

/** Class for inputs, selects and textareas. */
export const fieldClass =
  "w-full rounded-tile border border-line bg-field px-3.5 py-2.5 font-brand text-sm text-ink outline-none transition-colors placeholder:text-ink-muted/70 focus:border-navy focus:bg-white focus:ring-2 focus:ring-navy/15 disabled:opacity-60";

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={cx("block font-brand", wide && "sm:col-span-2")}>
      <span className="mb-1.5 block text-xs font-semibold text-ink-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

/* ---------- Surfaces ---------- */

type CardTone = "plain" | "mint" | "navy";

const CARD_TONES: Record<CardTone, string> = {
  plain: "border-card-line bg-white text-ink",
  mint: "border-transparent bg-mint text-ink",
  navy: "border-transparent bg-panel text-panel-text",
};

export function Card({
  tone = "plain",
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { tone?: CardTone }) {
  return <div className={cx("rounded-card border p-5 font-brand sm:p-6", CARD_TONES[tone], className)} {...rest} />;
}

/** One headline number with its label, as on the site's pricing tiles. */
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <Card>
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</div>
      <div className="mt-2 text-3xl font-medium tracking-tight text-ink">{value}</div>
      {note && <div className="mt-1 text-sm text-ink-muted">{note}</div>}
    </Card>
  );
}

/* ---------- Status ---------- */

export type BadgeTone = "neutral" | "navy" | "green" | "warn" | "danger";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-chip text-ink",
  navy: "bg-navy text-white",
  green: "bg-mint text-green-ink ring-1 ring-inset ring-accent/40",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={cx("inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 font-brand text-xs font-semibold", BADGE_TONES[tone])}>
      {children}
    </span>
  );
}

export function Notice({ tone = "danger", children }: { tone?: "danger" | "warn" | "green"; children: ReactNode }) {
  const tones = { danger: "bg-danger-soft text-danger", warn: "bg-warn-soft text-warn", green: "bg-mint text-green-ink" };
  return <div className={cx("rounded-tile p-3 font-brand text-sm", tones[tone])}>{children}</div>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-white p-8 text-center font-brand">
      <div className="text-base font-semibold text-ink">{title}</div>
      {children && <div className="mt-1 text-sm text-ink-muted">{children}</div>}
    </div>
  );
}

/* ---------- Tables ---------- */

export const table = {
  wrap: "overflow-x-auto rounded-card border border-card-line bg-white font-brand",
  th: "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted",
  td: "px-4 py-3 align-top text-sm text-ink",
  row: "border-t border-line/70 transition-colors hover:bg-surface",
};
