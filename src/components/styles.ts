// Pure style helpers. Safe to import from server and client components.
import type { Accent } from "@/content/tracks";

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export type Tone = Accent | "neutral";

/** Full class names are written out so Tailwind v4 scans every utility reliably. */
export const TONE: Record<Tone, { text: string; soft: string; solid: string; border: string; bar: string; top: string }> = {
  blue: { text: "text-blue-t", soft: "bg-blue/14", solid: "bg-blue", border: "border-blue/40", bar: "border-l-blue", top: "border-t-blue" },
  red: { text: "text-red-t", soft: "bg-red/14", solid: "bg-red", border: "border-red/40", bar: "border-l-red", top: "border-t-red" },
  yellow: { text: "text-yellow-t", soft: "bg-yellow/14", solid: "bg-yellow", border: "border-yellow/45", bar: "border-l-yellow", top: "border-t-yellow" },
  green: { text: "text-green-t", soft: "bg-green/14", solid: "bg-green", border: "border-green/40", bar: "border-l-green", top: "border-t-green" },
  purple: { text: "text-purple-t", soft: "bg-purple/14", solid: "bg-purple", border: "border-purple/40", bar: "border-l-purple", top: "border-t-purple" },
  neutral: { text: "text-muted", soft: "bg-fg/8", solid: "bg-muted", border: "border-line", bar: "border-l-line", top: "border-t-line" },
};

export type Variant = "primary" | "soft" | "ghost" | "danger";
export type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  primary: "plate border border-accent bg-accent text-accent-ink hover:border-accent-hi hover:bg-accent-hi",
  soft: "plate border border-blue/35 bg-blue/12 text-blue-t hover:border-blue/50 hover:bg-blue/18",
  ghost: "plate border border-line-strong bg-paper-2 text-fg hover:border-fg/35 hover:bg-paper-3",
  danger: "plate border border-red/35 bg-red/12 text-red-t hover:border-red/50 hover:bg-red/20",
};

const SIZE: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-[15px]",
};

/** Class names for a button or a link that looks like one. */
export function btn(variant: Variant = "primary", size: Size = "md", extra?: string): string {
  return cn(
    "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[background-color,border-color,color,transform] duration-[var(--dur-short)] ease-[var(--ease-out)] active:translate-y-px disabled:pointer-events-none disabled:opacity-50",
    VARIANT[variant],
    SIZE[size],
    extra,
  );
}
