import { isNativeApp, nativePlatform } from "./native";

// Browser-only camera helpers for the live scanner. Nothing here touches the server.
// Works in Chrome on Android and in Safari on iPhone (also when the app is added to the home screen).
// The camera needs a secure page (https, or localhost). Where it is missing or refused, the scanner falls back to the phone's own camera app.

export type CameraFacing = "environment" | "user";

export type CameraProblemKind = "denied" | "busy" | "none" | "insecure" | "unsupported" | "other";
export interface CameraProblem {
  kind: CameraProblemKind;
  message: string;
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** True when the page runs as an installed app (home screen icon, or the Android and iPhone app) and not in a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)").matches === true || nav.standalone === true || isNativeApp();
}

export function cameraSupport(): { ok: true } | { ok: false; problem: CameraProblem } {
  if (typeof window === "undefined") return { ok: false, problem: { kind: "unsupported", message: "The camera is not available here." } };
  if (!window.isSecureContext) {
    return { ok: false, problem: { kind: "insecure", message: "The camera only opens on a secure (https) page. Use the camera app button below instead." } };
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return { ok: false, problem: { kind: "unsupported", message: "This browser cannot open the camera inside the page. Use the camera app button below instead." } };
  }
  return { ok: true };
}

const errName = (e: unknown): string => (e && typeof e === "object" && "name" in e ? String((e as { name: unknown }).name) : "");

export function describeCameraProblem(e: unknown): CameraProblem {
  const n = errName(e);
  if (n === "NotAllowedError" || n === "SecurityError" || n === "PermissionDeniedError") {
    const app = nativePlatform();
    return {
      kind: "denied",
      message:
        app === "ios"
          ? "Camera access is blocked. Open the Settings app, tap AURIX, and turn Camera on. You can also use the camera app button below."
          : app === "android"
            ? "Camera access is blocked. Open Settings, then Apps, then AURIX, then Permissions, and allow Camera. You can also use the camera app button below."
            : isIOS()
              ? "Camera access is blocked. Open Settings, then Safari, then Camera, and choose Allow. You can also use the camera app button below."
              : "Camera access is blocked. Tap the lock icon next to the address, allow Camera, and try again. You can also use the camera app button below.",
    };
  }
  if (n === "NotReadableError" || n === "TrackStartError" || n === "AbortError") {
    return { kind: "busy", message: "Another app is using the camera. Close it and try again, or use the camera app button below." };
  }
  if (n === "NotFoundError" || n === "DevicesNotFoundError" || n === "OverconstrainedError") {
    return { kind: "none", message: "No camera was found on this device. Choose a photo instead, or pick the part from the library." };
  }
  return { kind: "other", message: "The camera could not be opened. Use the camera app button below instead." };
}

/** Opens the camera. Some phones refuse size hints, so it retries with fewer of them. Permission errors are passed straight on. */
export async function openCamera(facing: CameraFacing): Promise<MediaStream> {
  const md = navigator.mediaDevices;
  const attempts: MediaStreamConstraints[] = [
    { audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } } },
    { audio: false, video: { facingMode: { ideal: facing } } },
    { audio: false, video: true },
  ];
  let last: unknown;
  for (const c of attempts) {
    try {
      return await md.getUserMedia(c);
    } catch (e) {
      last = e;
      const n = errName(e);
      if (n === "NotAllowedError" || n === "SecurityError" || n === "PermissionDeniedError" || n === "NotReadableError") throw e;
    }
  }
  throw last;
}

export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => t.stop());
}

/** The flashlight, where the phone offers it (Chrome on Android does; Safari does not). */
export function torchSupported(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
  return caps.torch === true;
}

export async function setTorch(stream: MediaStream | null, on: boolean): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

/**
 * Takes the picture the person sees. The video fills its frame with "cover", so the same crop is cut from the video.
 * The result is a small JPEG, so a phone picture does not take long to send.
 */
export function captureVisible(video: HTMLVideoElement, frameW: number, frameH: number, maxSide = 1024, quality = 0.85): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || frameW <= 0 || frameH <= 0) return null;
  const scale = Math.max(frameW / vw, frameH / vh);
  const sw = Math.min(vw, frameW / scale);
  const sh = Math.min(vh, frameH / scale);
  const sx = (vw - sw) / 2;
  const sy = (vh - sh) / 2;
  const out = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * out));
  canvas.height = Math.max(1, Math.round(sh * out));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

// ───────────── is the picture steady and lit? ─────────────
export interface FrameStats {
  /** 0 (black) to 255 (white) */
  brightness: number;
  /** average change since the last sample, 0 (nothing moved) to 255. The first sample counts as moving. */
  motion: number;
}

/** Looks at a tiny copy of the video now and then. It tells the scanner when the picture holds still, so it can scan by itself. */
export class FrameWatcher {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private prev: Uint8ClampedArray | null = null;

  constructor(
    private readonly w = 48,
    private readonly h = 36,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
  }

  sample(video: HTMLVideoElement): FrameStats | null {
    if (!this.ctx || !video.videoWidth) return null;
    this.ctx.drawImage(video, 0, 0, this.w, this.h);
    let data: Uint8ClampedArray;
    try {
      data = this.ctx.getImageData(0, 0, this.w, this.h).data;
    } catch {
      return null;
    }
    const n = this.w * this.h;
    const lum = new Uint8ClampedArray(n);
    let sum = 0;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const y = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
      lum[i] = y;
      sum += y;
    }
    let motion = 255;
    if (this.prev) {
      let d = 0;
      for (let i = 0; i < n; i++) d += Math.abs(lum[i] - this.prev[i]);
      motion = d / n;
    }
    this.prev = lum;
    return { brightness: sum / n, motion };
  }

  reset(): void {
    this.prev = null;
  }
}
