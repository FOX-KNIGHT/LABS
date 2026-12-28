import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ESP32_BOARD, PART_NAMES, PART_PINS, PART_SHORT, TRACK_IDS } from "../src/content/part-types";
import { ESP32_PIN_OPTIONS, GPIO_INFO } from "../src/content/esp32";
import { CATEGORY_LABEL, PARTS } from "../src/content/parts";
import { FAMILY_IDS, FAMILY_KIT, LAB_STOCK, SHARED_ITEMS } from "../src/content/kits";
import { FAMILIES, GLOBAL_RULES, TRACKS } from "../src/content/tracks";
import { MILESTONES, SESSIONS, WEEKS } from "../src/content/schedule";
import { stepsFor } from "../src/content/path";
import { ASSESSMENT_BLURB, ROLES, RUBRIC } from "../src/content/rubric";
import { BADGES } from "../src/content/badges";
import { PIN_PLANS } from "../src/content/pinplans";
import { HOTSPOTS } from "../src/components/three/hotspots";
import { LEGAL_SECTIONS, LEGAL_UPDATED, REPLY_WITHIN, RETENTION } from "../src/content/legal";
import { PART_HINTS } from "../src/content/hints";
import { PART_QUIZZES } from "../src/content/quizzes";
import { SIMPLE_GUIDES } from "../src/content/simple-guides";
import { ERROR_PATTERNS } from "../src/content/errors";
import { POWER_CHECK_ITEMS } from "../src/content/power-checklist";
import { SIMPLE_HI, SIMPLE_OR, TRANSLATION_NOTE } from "../src/content/i18n";
import {
  BUYING_NOTES,
  CHAPTER_OPERATIONS,
  CORE_SUBSYSTEMS,
  EDGE_AI_TIER,
  GDGOC_WORKSHOP_PAIRS,
  IDEAS_NOTES,
  ITER_TEAM,
  PLATFORM_PRICE_CAVEAT,
  PLATFORM_RULES,
  PLATFORM_SUMMARY,
  PLATFORM_TIERS,
  PLAYBOOKS,
  PROBLEM_LANDSCAPE,
  RISK_REGISTER,
  SIH27_IDEAS,
  SIH27_META,
  STAGED_PURCHASING,
  TRUST_CAVEATS,
} from "../src/content/sih27";

const ROOT = process.cwd();

const bundle = {
  schemaVersion: 1,
  esp32Board: ESP32_BOARD,
  gpioInfo: Object.values(GPIO_INFO),
  pinOptions: ESP32_PIN_OPTIONS,
  partNames: PART_NAMES,
  partShort: PART_SHORT,
  categoryLabels: CATEGORY_LABEL,
  partPins: PART_PINS,
  parts: PARTS,
  hotspots: HOTSPOTS,
  familyIds: FAMILY_IDS,
  families: FAMILIES,
  tracks: TRACKS,
  globalRules: GLOBAL_RULES,
  familyKit: FAMILY_KIT,
  sharedItems: SHARED_ITEMS,
  labStock: LAB_STOCK,
  milestones: MILESTONES,
  sessions: SESSIONS,
  weeks: WEEKS,
  pathStepsByTrack: Object.fromEntries(TRACK_IDS.map((id) => [String(id), stepsFor(id)])),
  rubric: RUBRIC,
  roles: ROLES,
  assessmentBlurb: ASSESSMENT_BLURB,
  badges: BADGES,
  pinPlans: PIN_PLANS,
  hints: PART_HINTS,
  quizzes: PART_QUIZZES,
  simpleGuides: SIMPLE_GUIDES,
  errorPatterns: ERROR_PATTERNS,
  powerCheckItems: POWER_CHECK_ITEMS,
  translationNote: TRANSLATION_NOTE,
  localizedGuides: {
    hi: SIMPLE_HI,
    or: SIMPLE_OR,
  },
  legal: {
    updated: LEGAL_UPDATED,
    retention: RETENTION,
    replyWithin: REPLY_WITHIN,
    sections: LEGAL_SECTIONS,
  },
  sih27: {
    meta: SIH27_META,
    problemLandscape: PROBLEM_LANDSCAPE,
    platformRules: PLATFORM_RULES,
    platformTiers: PLATFORM_TIERS,
    platformPriceCaveat: PLATFORM_PRICE_CAVEAT,
    platformSummary: PLATFORM_SUMMARY,
    coreSubsystems: CORE_SUBSYSTEMS,
    edgeAiTier: EDGE_AI_TIER,
    ideasNotes: IDEAS_NOTES,
    ideas: SIH27_IDEAS,
    iterTeam: ITER_TEAM,
    gdgocWorkshopPairs: GDGOC_WORKSHOP_PAIRS,
    chapterOperations: CHAPTER_OPERATIONS,
    playbooks: PLAYBOOKS,
    stagedPurchasing: STAGED_PURCHASING,
    buyingNotes: BUYING_NOTES,
    riskRegister: RISK_REGISTER,
    trustCaveats: TRUST_CAVEATS,
  },
};

const json = `${JSON.stringify(bundle, null, 2)}\n`;

const targets = [
  join(ROOT, "android/app/src/main/assets/aurix-content.json"),
  join(ROOT, "ios/Aurix/Resources/aurix-content.json"),
];

for (const out of targets) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, json, "utf8");
  console.log(`Exported ${out} (${(Buffer.byteLength(json) / 1024).toFixed(1)} KB)`);
}
