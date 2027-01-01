// Pure searchable command & hardware reference index for the global Cmd+K Lab Palette.
// Safe on server, browser, and Node unit tests with zero network or DB calls.

import { describeRef, gpioNumber, GPIO_INFO } from "@/content/esp32";
import { ESP32_BOARD, PART_IDS, PART_NAMES, PART_SHORT } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { SIH27_IDEAS } from "@/content/sih27";
import { TRACKS } from "@/content/tracks";
import { partsForBench } from "./wiring/system";

export type CommandGroup = "workbench" | "parts" | "gpio" | "routes" | "tracks";

export interface CommandEntry {
  id: string;
  group: CommandGroup;
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
  keywords: string;
  detail?: string;
}

const BENCH_PART_SET = new Set(partsForBench());

const MEMBER_ROUTES: CommandEntry[] = [
  { id: "route:home", group: "routes", title: "Member home", subtitle: "Workspace overview, next directive, team kit status", href: "/w/iot", badge: "Page", keywords: "home overview cockpit dashboard" },
  { id: "route:workzone", group: "routes", title: "Workzone and part library", subtitle: "Searchable component catalog, 3D guides, and resistor tool", href: "/w/iot/workzone", badge: "Page", keywords: "workzone parts catalog library search resistor" },
  { id: "route:help", group: "workbench", title: "Help & debug lab", subtitle: "Error explainer, code explainer, circuit helper, and debug coach", href: "/w/iot/help", badge: "Help", keywords: "help error explainer won't upload wont upload brownout guru meditation compile failed port not found debug coach code explainer circuit idea" },
  { id: "route:bench", group: "workbench", title: "3D multi-component bench", subtitle: "Connect modules in 3D, check collisions, Wi-Fi ADC2 & Serial", href: "/w/iot/workzone/bench", badge: "3D Studio", keywords: "3d bench multi component wiring system usability serial" },
  { id: "route:resistor", group: "workbench", title: "Resistor & divider calculator", subtitle: "Decode 4-band color codes and verify 5 V to 3.3 V dividers", href: "/w/iot/workzone#lab-tools", badge: "Tool", keywords: "resistor color code voltage divider echo 1k 2k 3.3v" },
  { id: "route:path", group: "routes", title: "Build path", subtitle: "Four-week build checklist synced with your team", href: "/w/iot/path", badge: "Page", keywords: "build path checklist steps weeks" },
  { id: "route:submit", group: "routes", title: "Submit checkpoints", subtitle: "Hand in milestone links and review mentor notes", href: "/w/iot/submission", badge: "Page", keywords: "submit milestone viva links" },
  { id: "route:doubts", group: "routes", title: "Doubts Q&A", subtitle: "Ask mentors hardware questions and browse shared fixes", href: "/w/iot/doubts", badge: "Page", keywords: "doubts help questions mentors" },
  { id: "route:progress", group: "routes", title: "Progress & badges", subtitle: "Attendance percentage, earned badges, and leaderboard", href: "/w/iot/progress", badge: "Page", keywords: "progress attendance badges leaderboard" },
  { id: "route:team", group: "routes", title: "Team & kit", subtitle: "Teammates, track choice, and issued kit ledger", href: "/w/iot/team", badge: "Page", keywords: "team kit members track" },
  { id: "route:about", group: "routes", title: "About & feedback", subtitle: "Credits, privacy notice, and student event feedback form", href: "/w/iot/about", badge: "Page", keywords: "about feedback form rating credits privacy terms" },
  { id: "route:account", group: "routes", title: "Your profile & account", subtitle: "Edit full name, registration number, branch, and team role", href: "/w/iot/account", badge: "Profile", keywords: "profile edit name branch regno role account settings" },
  { id: "route:saved", group: "routes", title: "Offline saved guides", subtitle: "Cached 3D guides and offline 3D system bench", href: "/saved", badge: "Offline", keywords: "offline saved cache bench" },
  { id: "route:saved-bench", group: "workbench", title: "Offline 3D bench", subtitle: "Multi-component 3D workbench accessible without internet", href: "/saved/bench", badge: "Offline", keywords: "offline 3d bench saved tool" },
  { id: "route:saved-sih", group: "routes", title: "Offline SIH'27 plan", subtitle: "Cached SIH'27 hardware plan available without internet", href: "/saved/sih-27", badge: "Offline", keywords: "offline saved sih 27 sih27 plan" },
];

const HOST_ROUTES: CommandEntry[] = [
  { id: "host:overview", group: "routes", title: "Host overview", subtitle: "Live event telemetry, pending actions, and modules", href: "/host", badge: "Host", keywords: "host console overview dashboard" },
  { id: "host:desk", group: "routes", title: "Parts issue desk", subtitle: "Issue kits, returns, stock counts, and team ledger", href: "/host/desk", badge: "Host", keywords: "parts desk issue return inventory stock" },
  { id: "host:attendance", group: "routes", title: "Attendance board", subtitle: "Mark session attendance across participants", href: "/host/attendance", badge: "Host", keywords: "attendance mark session" },
  { id: "host:doubts", group: "routes", title: "Doubts queue", subtitle: "Reply to student doubts and publish shared solutions", href: "/host/doubts", badge: "Host", keywords: "doubts queue mentors reply" },
  { id: "host:submissions", group: "routes", title: "Submissions review", subtitle: "Approve or request changes on milestone links", href: "/host/submissions", badge: "Host", keywords: "submissions review checkpoints" },
  { id: "host:teams", group: "routes", title: "Teams & roster", subtitle: "Team formation, swap requests, and CSV roster import", href: "/host/teams", badge: "Host", keywords: "teams roster csv swaps" },
  { id: "host:scores", group: "routes", title: "Scoring & rubric", subtitle: "Team marks, individual viva grades, leaderboard", href: "/host/scores", badge: "Host", keywords: "scores viva leaderboard rubric" },
  { id: "host:judging-print", group: "routes", title: "Printable judging sheets", subtitle: "Print-ready rubric sheets and AI-drafted viva questions", href: "/host/scores/print", badge: "Print", keywords: "print judging sheet viva questions rubric pdf" },
  { id: "host:reports", group: "routes", title: "Reports & event summary", subtitle: "CSV exports, Ask the data, and aggregate-only event report", href: "/host/reports", badge: "Host", keywords: "reports csv export ask data event report summary" },
  { id: "host:announcements", group: "routes", title: "Announcements", subtitle: "Post notices and draft updates for participants", href: "/host/announcements", badge: "Host", keywords: "announcements notices updates draft broadcast" },
  { id: "host:activity", group: "routes", title: "Activity log", subtitle: "Audit trail of kit issues, team edits, and host actions", href: "/host/activity", badge: "Host", keywords: "activity log audit history" },
  { id: "host:hosts", group: "routes", title: "Hosts & invite codes", subtitle: "Manage mentors, volunteers, and host invite codes", href: "/host/hosts", badge: "Host", keywords: "hosts mentors volunteers invite codes permissions" },
  { id: "host:tracks", group: "routes", title: "Tracks & event settings", subtitle: "Track seats, join mode, switches, announcements", href: "/host/tracks", badge: "Host", keywords: "tracks settings event code switches" },
  { id: "host:account", group: "routes", title: "Host profile & settings", subtitle: "Edit your host display name and review permissions", href: "/host/account", badge: "Profile", keywords: "host profile edit display name account settings" },
];

const PART_SYNONYMS: Record<string, string> = {
  sg90: "servo twitching servo jitter motor shaking gate barrier arm angle",
  "basic-kit": "led not lighting dim led burnt led button floating resistor divider 1k 2k",
  "usb-cable": "won't upload wont upload not connecting no com port port not found brownout charge only",
  esp32: "won't upload wont upload connecting dots boot button flash reset wifi 2.4ghz adc2",
  oled: "blank oled black screen no display i2c not found 0x3c ssd1306",
  dht11: "nan temperature humidity failed to read dht",
  hcsr04: "distance 0 cm ultrasonic echo spike ruler 5v divider",
  rc522: "rfid not reading 0xff 0x00 card tag spi",
  relay: "relay clicking chattering active low not switching",
  mq2: "gas smoke hot sensor warm up baseline",
  ldr: "dark light sensor flickering adc",
  pir: "motion false trigger warm vent dome",
  jumpers: "loose wire broken wire continuity beep",
  breadboard: "split rail power row not connected",
  multimeter: "measure voltage continuity beep resistance",
  buzzer: "no sound passive active tone beep",
  keypad4x4: "wrong key pin matrix row col",
};

/** Builds all deterministic searchable entries for the requested workspace scope. */
export function buildCommandEntries(scope: "member" | "host" | "public"): CommandEntry[] {
  const partEntries: CommandEntry[] = PART_IDS.flatMap((id) => {
    const g = getPart(id);
    const guideHref = scope === "public" ? "/signin" : `/w/iot/workzone/${id}`;
    const syn = PART_SYNONYMS[id] ?? "";
    const items: CommandEntry[] = [
      {
        id: `part:${id}`,
        group: "parts",
        title: PART_NAMES[id],
        subtitle: g.tagline,
        href: guideHref,
        badge: g.category,
        keywords: `${id} ${PART_SHORT[id]} ${PART_NAMES[id]} ${g.category} ${g.tagline} ${g.aliases.join(" ")} ${syn}`,
      },
    ];
    if (scope !== "public" && BENCH_PART_SET.has(id)) {
      items.push({
        id: `bench-add:${id}`,
        group: "workbench",
        title: `Add ${PART_SHORT[id]} to 3D bench`,
        subtitle: `Mount ${PART_NAMES[id]} in multi-component 3D view`,
        href: `/w/iot/workzone/bench?add=${id}`,
        badge: "+3D",
        keywords: `add mount 3d bench ${id} ${PART_SHORT[id]} ${PART_NAMES[id]}`,
      });
    }
    return items;
  });

  const trackEntries: CommandEntry[] = TRACKS.map((t) => ({
    id: `track:${t.id}`,
    group: "tracks",
    title: `Track ${t.id}: ${t.name}`,
    subtitle: t.tagline,
    href: scope === "public" ? `/#tracks` : `/w/iot/workzone/bench?track=${t.id}`,
    badge: scope === "public" ? "Track" : "Load 3D",
    keywords: `track ${t.id} ${t.name} ${t.tagline}`,
  }));

  const seenPins = new Set<string>();
  const gpioEntries: CommandEntry[] = [...ESP32_BOARD.left, ...ESP32_BOARD.right]
    .filter((bp) => {
      if (seenPins.has(bp.ref)) return false;
      seenPins.add(bp.ref);
      return true;
    })
    .map((bp) => {
      const n = gpioNumber(bp.ref);
      const info = n != null ? GPIO_INFO[n] : undefined;
      const spec = describeRef(bp.ref);
      const tags: string[] = [];
      if (info?.adc?.unit === 1) tags.push("adc1 wifi-safe analog");
      if (info?.adc?.unit === 2) tags.push("adc2 blocked-during-wifi");
      if (info?.inputOnly) tags.push("input-only no-output no-pullup");
      if (info?.strapping) tags.push("strapping boot hazard");
      if (info?.flash) tags.push("spi-flash do-not-use");
      if (n === 21 || n === 22) tags.push("i2c sda scl default");
      if (n === 18 || n === 19 || n === 23 || n === 5) tags.push("vspi spi bus");

      return {
        id: `gpio:${bp.ref}`,
        group: "gpio",
        title: bp.ref.startsWith("GPIO") ? `${bp.ref} (${bp.label})` : `${bp.label} rail`,
        subtitle: spec,
        href: scope === "public" ? "/signin" : "/w/iot/workzone/esp32?tab=wiring",
        badge: info?.adc ? `ADC${info.adc.unit}` : bp.ref.startsWith("GPIO") ? "GPIO" : "Rail",
        keywords: `${bp.ref} ${bp.label} ${spec} ${tags.join(" ")}`,
        detail: spec,
      };
    });

  const routeList =
    scope === "host"
      ? [...HOST_ROUTES, ...MEMBER_ROUTES]
      : scope === "member"
        ? MEMBER_ROUTES
        : [
            { id: "pub:home", group: "routes" as const, title: "AURIX Overview", subtitle: "Landing page, 3D ESP32 board, and workshop tracks", href: "/", badge: "Page", keywords: "home landing esp32" },
            { id: "pub:signin", group: "routes" as const, title: "Sign in", subtitle: "Google Sign-In or demo personas", href: "/signin", badge: "Auth", keywords: "signin login google demo" },
            { id: "pub:app", group: "routes" as const, title: "Get Android & iPhone app", subtitle: "Install mobile app or offline PWA", href: "/app", badge: "Mobile", keywords: "android apk ios iphone app download" },
          ];

  const sihEntries: CommandEntry[] = [
    {
      id: "sih27:overview",
      group: "workbench",
      title: "SIH'27 plan",
      subtitle: "156-problem SIH hardware design plan, shared Tiers 0-3 platform & 8 builds",
      href: "/sih-27",
      badge: "SIH'27",
      keywords: "sih 27 sih27 plan 2027 roadmap siddhant tiers hardware",
    },
    {
      id: "sih27:platform",
      group: "workbench",
      title: "SIH'27 Shared Platform (Tiers 0-3)",
      subtitle: "ESP32-S3 N16R8, ADS1115 16-bit ADC, INA219, Heltec LoRa 865-868 MHz, Pi 5 Edge AI",
      href: "/sih-27?tab=platform",
      badge: "Platform",
      keywords: "esp32-s3 n16r8 ads1115 ina219 heltec lora 865 868 mhz gsr 853e hailo-8l sim7600 battery solar",
    },
    {
      id: "sih27:teams",
      group: "routes",
      title: "SIH'27 Teams & Staged Buying",
      subtitle: "ITER 6-seat split (270h / 165h fallback), 12 GDGoC pair splits, staged buying schedule",
      href: "/sih-27?tab=teams",
      badge: "Teams",
      keywords: "sih27 seats gdgoc pairs borrow shelf procurement buying cost 270h 165h",
    },
    {
      id: "sih27:playbooks",
      group: "routes",
      title: "SIH'27 Playbooks & 36h Drill",
      subtitle: "3-min demo timer, judge Q&A, test-log CSV, scope cuts, and 36-hour drill",
      href: "/sih-27?tab=playbooks",
      badge: "Drill",
      keywords: "sih27 demo timer judge qa 36 hour drill test log csv rubric",
    },
    {
      id: "sih27:risks",
      group: "routes",
      title: "SIH'27 Risks & Trust Audit",
      subtitle: "7 hardware mitigation plans and source price/hours/fit caveats",
      href: "/sih-27?tab=risks",
      badge: "Audit",
      keywords: "sih27 risks lithium lora clone fallback trust audit",
    },
    ...SIH27_IDEAS.map((idea) => ({
      id: `sih27:idea:${idea.id}`,
      group: "workbench" as const,
      title: `SIH'27 #${idea.rank}: ${idea.name}`,
      subtitle: `${idea.tagline} (${idea.answersSummary})`,
      href: "/sih-27?tab=ideas",
      badge: idea.platform,
      keywords: `sih27 ${idea.name} ${idea.answersFull.join(" ")} ${idea.answersPart.join(" ")} ${idea.partsAndCost}`,
    })),
  ];

  return [...routeList, ...sihEntries, ...partEntries, ...trackEntries, ...gpioEntries];
}

/** Filters and ranks command palette items purely by query terms without side effects. */
export function searchCommandItems(query: string, entries: CommandEntry[], limit = 12): CommandEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries.slice(0, limit);
  const terms = q.split(/\s+/).filter(Boolean);

  const scored: { entry: CommandEntry; score: number }[] = [];
  for (const entry of entries) {
    const hay = `${entry.title} ${entry.subtitle} ${entry.keywords}`.toLowerCase();
    if (!terms.every((t) => hay.includes(t))) continue;

    let score = 0;
    const titleLo = entry.title.toLowerCase();
    if (titleLo === q) score += 100;
    else if (titleLo.startsWith(q)) score += 60;
    else if (titleLo.includes(q)) score += 35;
    if (entry.group === "workbench") score += 10;
    if (entry.group === "parts" && terms.some((t) => entry.id.includes(t))) score += 15;
    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return scored.slice(0, limit).map((s) => s.entry);
}
