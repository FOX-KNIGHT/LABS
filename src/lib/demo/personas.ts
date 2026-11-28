// Sample people for demo mode. Demo mode lets anyone sign in as one of them, so it is for trials only.
export interface Persona {
  email: string;
  name: string;
  blurb: string;
  group: "Host console" | "Participant";
}

const d = (n: string) => `${n}@demo.aurix.test`;

/** The event code in demo mode, so the join screen can be tried. */
export const DEMO_EVENT_CODE = "DEMO2026";

export const PERSONAS: Persona[] = [
  { email: d("lead"), name: "Demo Lead", blurb: "Lead host: everything", group: "Host console" },
  { email: d("mentor"), name: "Demo Mentor", blurb: "Mentor: doubts and submissions", group: "Host console" },
  { email: d("volunteer"), name: "Demo Volunteer", blurb: "Lab volunteer: issue and return parts", group: "Host console" },
  { email: d("aarav"), name: "Aarav Nanda", blurb: "Team Nova, Track 1, full kit, M1 approved", group: "Participant" },
  { email: d("diya"), name: "Diya Mishra", blurb: "Team Pulse, Track 1, partial kit", group: "Participant" },
  { email: d("kabir"), name: "Kabir Das", blurb: "Team Vector, Track 3, nothing issued yet", group: "Participant" },
  { email: d("meera"), name: "Meera Rath", blurb: "Team Helix, no track yet, can pick", group: "Participant" },
  { email: d("newcomer"), name: "Newcomer", blurb: "Not registered: sees the join screen. Event code: DEMO-2026", group: "Participant" },
];

export function demoPersona(email: string): Persona | null {
  const p = PERSONAS.find((x) => x.email === email);
  if (p) return p;
  return null;
}
