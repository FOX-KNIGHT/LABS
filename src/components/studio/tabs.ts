// The tabs of the part studio. A plain module, so the server page can read the web address and the studio can use the same names.

export type TabId = "guide" | "try" | "wiring" | "code" | "safety" | "tracks";
export type ViewId = "pinout" | "diagram" | "check";

export const TAB_IDS: readonly TabId[] = ["guide", "try", "wiring", "code", "safety", "tracks"];
export const VIEW_IDS: readonly ViewId[] = ["pinout", "diagram", "check"];
