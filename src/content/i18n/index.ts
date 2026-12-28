import type { PartId } from "../part-types";
import { SIMPLE_HI } from "./hi";
import { SIMPLE_OR } from "./or";

export type GuideLocale = "en" | "hi" | "or";

export interface LocalizedSimplePart {
  what: string;
  why: string;
  how: readonly string[];
  taskTitles: readonly [string, string, string];
  safety: readonly string[];
  mistakes: readonly string[];
}

export interface LocalizedGuidePack {
  locale: "hi" | "or";
  label: string;
  machineAssisted: true;
  reviewed: false;
  note: string;
  parts: Record<PartId, LocalizedSimplePart>;
}

export const GUIDE_LOCALES: { id: GuideLocale; label: string }[] = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "or", label: "ଓଡ଼ିଆ" },
];

export const TRANSLATION_NOTE = "Translated with AI help. Tell a host if something reads wrong.";

export function getLocalizedGuide(locale: GuideLocale, partId: PartId): LocalizedSimplePart | null {
  if (locale === "hi") return SIMPLE_HI.parts[partId] ?? null;
  if (locale === "or") return SIMPLE_OR.parts[partId] ?? null;
  return null;
}

export { SIMPLE_HI, SIMPLE_OR };
