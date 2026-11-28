// The list of built files the saved guides need: every script and style sheet of the app, and the Latin fonts.
// It is made once, when the app is built, so it always matches this version. Saving the whole list is what makes a guide open with no
// connection even for the parts of a page that load late (the 3D viewer), which cannot be found from the page's own HTML.
import { readdir } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static";

async function walk(dir: string, base: string): Promise<string[]> {
  const out: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const rel = `${base}/${e.name}`;
    if (e.isDirectory()) out.push(...(await walk(path.join(dir, e.name), rel)));
    else out.push(rel);
  }
  return out;
}

export async function GET() {
  const root = path.join(process.cwd(), process.env.NEXT_DIST_DIR || ".next", "static");
  const all = await walk(root, "/_next/static");
  const files = all.filter((f) => /\.(?:js|css)$/.test(f) || /-latin-(?!ext)[^/]*\.woff2$/.test(f)).sort();
  return Response.json({ build: process.env.NEXT_PUBLIC_BUILD_ID ?? "", files });
}
