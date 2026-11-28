import { C, defaultSettings, type ActivityEntry, type AttendanceRecord, type PathProgress, type Announcement, type Doubt, type Host, type KitDoc, type LedgerEntry, type Member, type Settings, type StockDoc, type Submission, type SwapRequest, type Team, type TeamScore, type TrackSlot } from "@/lib/types";
import { FAMILY_KIT } from "@/content/kits";
import { getTrack } from "@/content/tracks";
import { addDays } from "@/content/schedule";
import type { PartId, TrackId } from "@/content/part-types";
import type { Store } from "@/lib/store";
import { ALL_COLLECTIONS } from "@/lib/types";
import { DEMO_EVENT_CODE, PERSONAS } from "./personas";

const iso = (minsAgo: number) => new Date(Date.now() - minsAgo * 60000).toISOString();
const em = (n: string) => `${n}@demo.aurix.test`;

const FIRST = ["Aarav", "Diya", "Kabir", "Meera", "Ishaan", "Anaya", "Rohan", "Saanvi", "Vihaan", "Tara", "Arjun", "Myra", "Neel", "Riya", "Advait", "Kiara", "Dev", "Pari", "Yash", "Zoya", "Om", "Nisha", "Rudra", "Anvi", "Parth", "Esha", "Veer", "Lata", "Jay", "Ritu", "Sahil", "Disha", "Tanay", "Urvi", "Harsh", "Sia", "Ayaan", "Navya", "Krish", "Mahi"];
const LAST = ["Nanda", "Mishra", "Das", "Rath", "Patra", "Sahoo", "Behera", "Mohanty", "Panda", "Swain"];

/** Fill an empty store with a believable mid-event snapshot (Week 2). Safe to call again after a reset. */
export async function seedDemo(s: Store): Promise<void> {
  await s.clear(ALL_COLLECTIONS);
  const today = new Date().toISOString().slice(0, 10);
  const settings: Settings = {
    ...defaultSettings(),
    editionName: "AURIX IoT Lab (demo)",
    startDate: addDays(today, -8),
    trackPickMode: "open",
    joinCode: DEMO_EVENT_CODE,
    showLeaderboard: true,
    updatedAt: iso(60),
    updatedBy: em("lead"),
  };

  // hosts
  const hosts: Host[] = [
    { email: em("lead"), name: "Demo Lead", level: "lead", active: true, via: "bootstrap", addedBy: "system", addedAt: iso(9000) },
    { email: em("mentor"), name: "Demo Mentor", level: "mentor", active: true, via: "list", addedBy: em("lead"), addedAt: iso(8000) },
    { email: em("volunteer"), name: "Demo Volunteer", level: "volunteer", active: true, via: "list", addedBy: em("lead"), addedAt: iso(8000) },
  ];

  // teams and members
  const names = ["Nova", "Pulse", "Orbit", "Vector", "Photon", "Quanta", "Helix", "Zenith"];
  const trackOf: Record<string, TrackId | null> = { Nova: 1, Pulse: 1, Orbit: 2, Vector: 3, Photon: 3, Quanta: 5, Helix: null, Zenith: null };
  const personaFor: Record<string, [string, string]> = { Nova: ["aarav", "Aarav Nanda"], Pulse: ["diya", "Diya Mishra"], Vector: ["kabir", "Kabir Das"], Helix: ["meera", "Meera Rath"] };
  const teams: Team[] = [];
  const members: Member[] = [];
  let n = 0;
  names.forEach((name, ti) => {
    const t: Team = {
      id: `t-${name.toLowerCase()}`, name: `Team ${name}`, code: `${name.slice(0, 3).toUpperCase()}${23 + ti}K`.slice(0, 6).padEnd(6, "X"), memberEmails: [], roles: {},
      section: ti < 4 ? "A" : "B", trackId: trackOf[name], trackPickedAt: trackOf[name] ? iso(300 - ti * 20) : null, source: "host", createdBy: em("lead"), createdAt: iso(9000),
    };
    const persona = personaFor[name];
    for (let i = 0; i < 5; i++) {
      const first = FIRST[n % FIRST.length];
      const last = LAST[(n * 3) % LAST.length];
      const isPersona = i === 0 && !!persona;
      const email = isPersona ? em(persona[0]) : em(`${first.toLowerCase()}.${n}`);
      const full = isPersona ? persona[1] : `${first} ${last}`;
      const invited = !isPersona && n % 7 === 0;
      members.push({ email, name: full, regNo: `2441${String(100 + n).padStart(4, "0")}`, branch: "CSE", teamId: t.id, status: invited ? "invited" : "active", source: "roster", createdAt: iso(9000), lastSeenAt: invited ? null : iso(120 + n) });
      t.memberEmails.push(email);
      n++;
    }
    const roles = ["Hardware lead", "Firmware lead", "Cloud and data lead", "Documentation lead", "Integrator"];
    t.memberEmails.forEach((e, i) => (t.roles[e] = roles[i]));
    teams.push(t);
  });
  // a few people who are on the roster but not in a team yet
  ["Tanay", "Urvi", "Harsh"].forEach((f, i) => members.push({ email: em(`${f.toLowerCase()}.free`), name: `${f} ${LAST[i]}`, regNo: `2441${String(200 + i)}`, branch: "ECE", teamId: null, status: "invited", source: "roster", createdAt: iso(9000), lastSeenAt: null }));

  // track seats
  const slots: TrackSlot[] = [];
  for (const t of teams) {
    if (!t.trackId) continue;
    const slot = slots.find((x) => x.trackId === t.trackId);
    if (slot) slot.teamIds.push(t.id);
    else slots.push({ trackId: t.trackId, teamIds: [t.id] });
  }
  settings.pickOrder = ["t-nova", "t-pulse", "t-orbit", "t-vector", "t-photon", "t-quanta", "t-helix", "t-zenith"];

  // kits and ledger
  const kits: KitDoc[] = [];
  const ledger: LedgerEntry[] = [];
  const stock: StockDoc[] = [{ partId: "hcsr04", writtenOff: 1 }];
  const give = (team: Team, skip: PartId[] = [], extra: [PartId, number][] = []) => {
    const t = getTrack(team.trackId);
    if (!t) return;
    const kit: KitDoc = { teamId: team.id, issued: {}, updatedAt: iso(200) };
    for (const [p, q] of Object.entries(FAMILY_KIT[t.family]) as [PartId, number][]) {
      if (skip.includes(p)) continue;
      kit.issued[p] = q;
      ledger.push({ id: `l-${team.id}-${p}`, at: iso(240), teamId: team.id, teamName: team.name, partId: p, qty: q, type: "issue", by: em("volunteer"), byName: "Demo Volunteer", note: "Full kit" });
    }
    for (const [p, q] of extra) {
      kit.issued[p] = q;
      ledger.push({ id: `l-${team.id}-${p}-x`, at: iso(100), teamId: team.id, teamName: team.name, partId: p, qty: q, type: "issue", by: em("volunteer"), byName: "Demo Volunteer", note: "Borrowed" });
    }
    kits.push(kit);
  };
  const by = (name: string) => teams.find((t) => t.name === `Team ${name}`) as Team;
  give(by("Nova"));
  give(by("Pulse"), ["hcsr04"], [["multimeter", 1]]);
  give(by("Vector"), ["rc522", "keypad4x4", "pir", "sg90", "buzzer", "esp32", "breadboard", "jumpers", "usb-cable", "storage-box"]);
  kits.pop(); // Vector holds nothing yet
  give(by("Quanta"));
  ledger.push({ id: "l-dmg", at: iso(150), teamId: by("Pulse").id, teamName: "Team Pulse", partId: "hcsr04", qty: 1, type: "damaged", by: em("volunteer"), byName: "Demo Volunteer", note: "Cracked transducer, swapped for a new one" });

  // submissions
  const sub = (team: Team, m: "m1" | "m2", status: Submission["status"], feedback = ""): Submission => ({
    id: `${team.id}__${m}`, teamId: team.id, teamName: team.name, milestoneId: m,
    links: m === "m1" ? { "kit-photo": "https://drive.google.com/file/d/demo-kit-photo/view", "bench-log": "https://docs.google.com/spreadsheets/d/demo-bench-log" } : { "loop-video": "https://youtu.be/demo-loop", dashboard: "https://example.com/dashboard", repo: "https://github.com/demo-team/loop" },
    note: "", status, feedback, version: 1, submittedBy: team.memberEmails[0], submittedAt: iso(500), updatedAt: iso(400), reviewedBy: status === "submitted" ? null : em("mentor"), reviewedAt: status === "submitted" ? null : iso(380),
  });
  const submissions = [sub(by("Nova"), "m1", "approved"), sub(by("Pulse"), "m1", "submitted"), sub(by("Orbit"), "m1", "changes", "The photo shows only half the parts. Lay out the whole kit and send it again."), sub(by("Nova"), "m2", "submitted")];

  // doubts
  const doubts: Doubt[] = [
    {
      id: "d-1", teamId: by("Nova").id, teamName: "Team Nova", trackId: 1, askedBy: teams[0].memberEmails[0], askedByName: members[0].name, title: "HC-SR04 reads 0 cm sometimes", category: "wiring", partId: "hcsr04", status: "answered", isPublic: true,
      body: "Our distance sensor sometimes returns 0 cm even with a wall 30 cm away. The wiring looks right.", createdAt: iso(1400), updatedAt: iso(1300),
      replies: [{ id: "r-1", by: em("mentor"), byName: "Demo Mentor", side: "host", at: iso(1300), text: "A zero usually means the echo never came back in time. Check that ECHO goes through the divider and that you call pulseIn() with a timeout of 30000 microseconds. Then treat 0 as 'no reading'." }],
    },
    { id: "d-2", teamId: by("Pulse").id, teamName: "Team Pulse", trackId: 1, askedBy: teams[1].memberEmails[0], askedByName: members[5].name, title: "Servo makes the board reset", category: "hardware", partId: "sg90", status: "open", isPublic: false, body: "When the servo moves, the ESP32 restarts. It runs fine without the servo.", createdAt: iso(200), updatedAt: iso(200), replies: [] },
    { id: "d-3", teamId: by("Quanta").id, teamName: "Team Quanta", trackId: 5, askedBy: teams[5].memberEmails[0], askedByName: members[25].name, title: "Can the relay switch a table fan?", category: "process", partId: "relay", status: "resolved", isPublic: false, body: "Is a mains table fan allowed for the cooling demo?", createdAt: iso(2000), updatedAt: iso(1800), replies: [{ id: "r-3", by: em("mentor"), byName: "Demo Mentor", side: "host", at: iso(1900), text: "No mains. Use a 5 V USB fan or a small 12 V fan on a separate supply." }] },
  ];

  const announcements: Announcement[] = [
    { id: "n-1", title: "Kit desk hours", body: "The lab desk is open during both weekly sessions and for 30 minutes after. Bring your team code when you collect or return parts.", pinned: true, trackId: null, createdBy: em("lead"), createdByName: "Demo Lead", createdAt: iso(3000) },
    { id: "n-2", title: "Warning stick teams: sweep tips", body: "Fire the two ultrasonic sensors one after the other and wait about 50 ms between pings so the echoes do not mix.", pinned: false, trackId: 1, createdBy: em("mentor"), createdByName: "Demo Mentor", createdAt: iso(900) },
  ];

  const swaps: SwapRequest[] = [
    {
      id: "s-1", requester: teams[6].memberEmails[1], requesterName: members[31].name, teamId: teams[6].id, teamName: "Team Helix", kind: "move", withEmail: null, withName: null, toTeamId: teams[7].id, toTeamName: "Team Zenith",
      reason: "Our section timings clash with another course.", status: "pending", createdAt: iso(300), decidedBy: null, decidedAt: null, decisionNote: "",
    },
  ];

  const scores: TeamScore[] = [{ teamId: by("Nova").id, m1: 6, m2: null, m3: null, prototype: null, documentation: null, viva: {}, notes: "", updatedBy: em("lead"), updatedAt: iso(380) }];

  const attendance: AttendanceRecord[] = [];
  members.forEach((m, i) => {
    if (!m.teamId) return;
    for (const session of [1, 2]) {
      let status: AttendanceRecord["status"] = "present";
      if (m.email === em("kabir")) status = session === 2 ? "late" : "present";
      else if (i % 11 === 4 && session === 1) status = "absent";
      else if (i % 9 === 5 && session === 2) status = "late";
      else if (i === 13 && session === 2) status = "excused";
      else if (i % 13 === 8) status = "absent";
      attendance.push({ id: `${session}__${m.email}`, session, email: m.email, name: m.name, teamId: m.teamId, status, note: "", markedBy: em("volunteer"), markedByName: "Demo Volunteer", markedAt: iso(session === 1 ? 9000 : 4300) });
    }
  });

  const pathProgress: PathProgress[] = [
    { teamId: "t-vector", done: Object.fromEntries(["t3-w1-01", "t3-w1-02", "t3-w1-03"].map((k, i) => [k, { by: em("kabir"), byName: "Kabir Das", at: iso(3000 - i * 400) }])), updatedAt: iso(2200) },
    { teamId: "t-nova", done: Object.fromEntries(["t1-w1-01", "t1-w1-02", "t1-w1-03", "t1-w1-04", "t1-w1-05", "t1-w1-06"].map((k, i) => [k, { by: em("aarav"), byName: "Aarav Nanda", at: iso(5000 - i * 300) }])), updatedAt: iso(3400) },
  ];

  const activity: ActivityEntry[] = [
    { id: "a-1", at: iso(240), actor: em("volunteer"), actorName: "Demo Volunteer", actorRole: "volunteer", action: "kit.move", summary: "Team Nova: 11 issued", target: by("Nova").id },
    { id: "a-2", at: iso(300), actor: em("aarav"), actorName: "Aarav Nanda", actorRole: "member", action: "track.pick", summary: "Team Nova picked Track 1 (Warning stick)", target: by("Nova").id },
    { id: "a-3", at: iso(380), actor: em("mentor"), actorName: "Demo Mentor", actorRole: "mentor", action: "submission.review", summary: "Approved Team Nova M1", target: "" },
  ];

  const put = async <T extends object>(col: string, docs: T[], key: keyof T) => {
    for (const d of docs) await s.set(col, String(d[key]), d);
  };
  await s.set(C.settings, "main", settings);
  await put(C.hosts, hosts, "email");
  await put(C.teams, teams, "id");
  await put(C.members, members, "email");
  await put(C.slots, slots, "trackId");
  await put(C.kits, kits, "teamId");
  await put(C.ledger, ledger, "id");
  await put(C.stock, stock, "partId");
  await put(C.submissions, submissions, "id");
  await put(C.doubts, doubts, "id");
  await put(C.announcements, announcements, "id");
  await put(C.swaps, swaps, "id");
  await put(C.scores, scores, "teamId");
  await put(C.activity, activity, "id");
  await put(C.attendance, attendance, "id");
  await put(C.pathProgress, pathProgress, "teamId");
  void PERSONAS;
}
