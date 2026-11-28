// Checks a photo that arrives from the browser. The photo is only passed on to the AI provider. It is never stored.

export interface ParsedImage {
  mime: "image/jpeg" | "image/png" | "image/webp";
  base64: string;
  bytes: number;
}

export const MAX_IMAGE_BYTES = 2_500_000;
const MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Accepts a data URL ("data:image/jpeg;base64,...") or plain base64 plus a mime type. Returns null when it is not a usable photo. */
export function parseImage(input: unknown, fallbackMime?: unknown): ParsedImage | null {
  if (typeof input !== "string" || input.length < 100 || input.length > MAX_IMAGE_BYTES * 1.4) return null;
  let mime = typeof fallbackMime === "string" ? fallbackMime : "image/jpeg";
  let data = input;
  const m = /^data:([a-z/+.-]+);base64,/i.exec(input);
  if (m) {
    mime = m[1].toLowerCase();
    data = input.slice(m[0].length);
  }
  if (mime === "image/jpg") mime = "image/jpeg";
  if (!MIMES.has(mime)) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const bytes = Math.floor((data.length * 3) / 4) - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (bytes < 60 || bytes > MAX_IMAGE_BYTES) return null;
  // check the file signature so a text file cannot pass as a photo
  const head = Buffer.from(data.slice(0, 24), "base64");
  const isJpeg = head[0] === 0xff && head[1] === 0xd8;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const isWebp = head.subarray(0, 4).toString("ascii") === "RIFF" && head.subarray(8, 12).toString("ascii") === "WEBP";
  if (!(isJpeg || isPng || isWebp)) return null;
  return { mime: mime as ParsedImage["mime"], base64: data, bytes };
}
