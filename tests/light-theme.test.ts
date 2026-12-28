import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FORBIDDEN = ["[data-theme", "prefers-color-scheme: dark", "color-scheme: dark"];

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(full);
  }
  return out;
}

describe("light-only theme", () => {
  it("contains no dark theme selectors or dark color-scheme declarations in src/ or public/offline.html", () => {
    const files = [...walk("src", [".css", ".tsx", ".ts"]), "public/offline.html"];
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const needle of FORBIDDEN) {
        if (text.includes(needle)) hits.push(`${file} -> ${needle}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
