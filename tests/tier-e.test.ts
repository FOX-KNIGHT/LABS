import { describe, expect, it } from "vitest";
import { PART_IDS } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { SIMPLE_HI, SIMPLE_OR, TRANSLATION_NOTE, getLocalizedGuide } from "@/content/i18n";

describe("Phase 4 Tier E: Hindi and Odia simple-layer translations", () => {
  it("marks both packs machineAssisted: true, reviewed: false, with the required note", () => {
    for (const pack of [SIMPLE_HI, SIMPLE_OR]) {
      expect(pack.machineAssisted).toBe(true);
      expect(pack.reviewed).toBe(false);
      expect(pack.note).toBe(TRANSLATION_NOTE);
    }
    expect(TRANSLATION_NOTE).toBe("Translated with AI help. Tell a host if something reads wrong.");
  });

  it("covers all 19 part guides with aligned task, safety, and mistake counts", () => {
    const devanagariRe = /[\u0900-\u097F]/;
    const odiaRe = /[\u0B00-\u0B7F]/;

    for (const id of PART_IDS) {
      const part = getPart(id);
      const hi = getLocalizedGuide("hi", id);
      const or = getLocalizedGuide("or", id);

      expect(hi, `missing hi guide for ${id}`).toBeTruthy();
      expect(or, `missing or guide for ${id}`).toBeTruthy();
      expect(getLocalizedGuide("en", id)).toBeNull();

      expect(devanagariRe.test(hi!.what)).toBe(true);
      expect(devanagariRe.test(hi!.why)).toBe(true);
      expect(odiaRe.test(or!.what)).toBe(true);
      expect(odiaRe.test(or!.why)).toBe(true);

      expect(hi!.how.length).toBe(3);
      expect(or!.how.length).toBe(3);
      expect(hi!.taskTitles).toHaveLength(part.tryThis.length);
      expect(or!.taskTitles).toHaveLength(part.tryThis.length);
      expect(hi!.safety).toHaveLength(part.safety.length);
      expect(or!.safety).toHaveLength(part.safety.length);
      expect(hi!.mistakes).toHaveLength(part.mistakes.length);
      expect(or!.mistakes).toHaveLength(part.mistakes.length);
    }
  });
});
