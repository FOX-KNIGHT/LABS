// Facts shown in the privacy notice and terms of use. Edit here so both pages and exports stay in sync.

/** Shown at the top of both pages. Change it whenever the text changes. */
export const LEGAL_UPDATED = "27 December 2026";

/** How long records are kept after an event ends, as a phrase that finishes "We keep your data ...". */
export const RETENTION = "while the event runs and for up to 12 months after it ends, unless you delete your account sooner";

/** How quickly the club promises to answer a request about someone's data. */
export const REPLY_WITHIN = "30 days";

export interface LegalSectionDoc {
  id: string;
  doc: "privacy" | "terms";
  title: string;
  body: string;
}

export const LEGAL_SECTIONS: LegalSectionDoc[] = [
  {
    id: "priv-who",
    doc: "privacy",
    title: "Who runs AURIX",
    body: "GDGoC ITER (Google Developer Group on Campus at ITER, S'O'A University, Bhubaneswar, India) runs AURIX strictly for managing the hands-on IoT lab and SIH'27 engineering preparation. Zero ads or cross-site tracking.",
  },
  {
    id: "priv-data",
    doc: "privacy",
    title: "What AURIX keeps",
    body: "Sign-in name and email, registration number and branch, team membership and role, build path progress and quiz status, doubts and replies, checkpoint links, hardware issue/return ledger, attendance marks, optional workshop feedback, and viva/rubric marks.",
  },
  {
    id: "priv-ai",
    doc: "privacy",
    title: "AI help and voice input",
    body: "Text you type into AI help tools is sent to Google's Gemini service to generate answers. Depending on the plan used, Google may use submitted text to improve its products, so leave personal details, passwords, Wi-Fi names, and keys out of prompts. Voice input uses your browser's own speech service, which may send audio to that service to transcribe text into the box.",
  },
  {
    id: "priv-delete",
    doc: "privacy",
    title: "Retention & Delete Account",
    body: `Records are kept ${RETENTION}. You can delete your account at any time in Profile & Account by typing DELETE; shared team items are anonymized to "Former member" and inquiries are answered within ${REPLY_WITHIN}.`,
  },
  {
    id: "terms-use",
    doc: "terms",
    title: "Account & Lab Rules",
    body: "Use your own account, keep event/host invite codes private, submit only your team's work, respect daily usage limits, and follow lab electrical safety rules (no mains work, use 5V->3.3V dividers on ECHO/MQ-2).",
  },
  {
    id: "terms-ai",
    doc: "terms",
    title: "AI suggestions and decisions",
    body: "AI answers can be wrong or incomplete. Always check wiring, code, and safety notes against the part guide and with a mentor. Hosts decide every score, approval, and attendance mark — AI never writes scores or grades.",
  },
  {
    id: "terms-guides",
    doc: "terms",
    title: "Teaching Material & Guides",
    body: "Always verify part markings, pinouts, and polarity with the guide or a mentor before powering circuits via USB or external supplies.",
  },
  {
    id: "terms-kits",
    doc: "terms",
    title: "Lab Hardware & Kits",
    body: "Hardware kits remain property of GDGoC ITER / college lab desk. Issue, return, damage, and loss records are maintained by lab hosts on the Parts Desk ledger.",
  },
];
