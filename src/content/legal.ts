// The few facts in the privacy notice and the terms that the club may want to change. Edit them here; both pages read from this file.

/** Shown at the top of both pages. Change it whenever the text changes. */
export const LEGAL_UPDATED = "24 November 2026";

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
    body: "Sign-in name and email, registration number and branch, team membership and role, build path progress, doubts and replies, checkpoint links, hardware issue/return ledger, attendance marks, and viva/rubric marks.",
  },
  {
    id: "priv-photos",
    doc: "privacy",
    title: "Photos you scan",
    body: "Part scanner and wiring check photos are sent transiently for recognition and never stored on AURIX servers. Keep faces, ID cards, and screens out of the camera frame.",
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
    body: "Use your own account, keep event/host invite codes private, submit only your team's work, respect daily scanner limits, and follow lab electrical safety rules (no mains work, use 5V->3.3V dividers on ECHO/MQ-2).",
  },
  {
    id: "terms-guides",
    doc: "terms",
    title: "Scanner & Teaching Material",
    body: "Camera part recognition is advisory only — always verify part markings, pinouts, and polarity with the guide or a mentor before powering circuits via USB or external supplies.",
  },
  {
    id: "terms-kits",
    doc: "terms",
    title: "Lab Hardware & Kits",
    body: "Hardware kits remain property of GDGoC ITER / college lab desk. Issue, return, damage, and loss records are maintained by lab hosts on the Parts Desk ledger.",
  },
];
