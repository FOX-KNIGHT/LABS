// Subtle zero-cost tactile feedback and native Web Share helpers for mobile and Capacitor shells.

export function hapticTap(): void {
  try {
    navigator?.vibrate?.(10);
  } catch {
    /* unsupported */
  }
}

export function hapticConfirm(): void {
  try {
    navigator?.vibrate?.([12, 24, 16]);
  } catch {
    /* unsupported */
  }
}

export function hapticWarn(): void {
  try {
    navigator?.vibrate?.([22, 35, 22]);
  } catch {
    /* unsupported */
  }
}

/** Uses the native phone Share Sheet when available, otherwise copies cleanly to clipboard. */
export async function shareOrCopy(payload: { title: string; text?: string; url?: string }): Promise<"shared" | "copied" | "failed"> {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share(payload);
      return "shared";
    }
    const content = payload.url ?? payload.text ?? "";
    if (content && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(content);
      return "copied";
    }
    return "failed";
  } catch {
    try {
      const content = payload.url ?? payload.text ?? "";
      if (content && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        return "copied";
      }
    } catch {
      /* ignore */
    }
    return "failed";
  }
}
