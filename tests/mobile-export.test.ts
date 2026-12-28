import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PARTS } from "@/content/parts";
import { GPIO_INFO } from "@/content/esp32";
import { PIN_PLANS } from "@/content/pinplans";
import { SIH27_IDEAS } from "@/content/sih27";
import { TRACKS } from "@/content/tracks";

const ROOT = join(__dirname, "..");

describe("native mobile content bundle", () => {
  it("keeps synchronized JSON bundles in both android and ios assets", () => {
    const androidJson = readFileSync(join(ROOT, "android/app/src/main/assets/aurix-content.json"), "utf8");
    const iosJson = readFileSync(join(ROOT, "ios/Aurix/Resources/aurix-content.json"), "utf8");
    expect(androidJson).toBe(iosJson);

    const parsed = JSON.parse(androidJson);
    expect(parsed.parts).toHaveLength(PARTS.length);
    expect(parsed.gpioInfo).toHaveLength(Object.keys(GPIO_INFO).length);
    expect(parsed.tracks).toHaveLength(TRACKS.length);
    expect(parsed.pinPlans).toHaveLength(PIN_PLANS.length);
    expect(parsed.sih27.ideas).toHaveLength(SIH27_IDEAS.length);
    expect(Object.keys(parsed.pathStepsByTrack)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(Object.keys(parsed.hints)).toHaveLength(PARTS.length);
    expect(Object.keys(parsed.quizzes)).toHaveLength(PARTS.length);
    expect(Object.keys(parsed.simpleGuides)).toHaveLength(PARTS.length);
    expect(parsed.errorPatterns.length).toBeGreaterThanOrEqual(25);
    expect(Object.keys(parsed.powerCheckItems)).toContain("no-mains");
    expect(Object.keys(parsed.localizedGuides.hi.parts)).toHaveLength(PARTS.length);
    expect(Object.keys(parsed.localizedGuides.or.parts)).toHaveLength(PARTS.length);
    expect(parsed.localizedGuides.hi.machineAssisted).toBe(true);
    expect(parsed.localizedGuides.or.reviewed).toBe(false);
  });
});
