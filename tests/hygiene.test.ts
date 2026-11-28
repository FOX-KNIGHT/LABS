import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

describe("rules that keep the site light on the server", () => {
  it("uses our Link, which does not fetch pages ahead of a tap, and never next/link directly", () => {
    const offenders = files(SRC)
      .filter((f) => !f.endsWith(join("components", "link.tsx")))
      .filter((f) => /from\s+["']next\/link["']/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });

  it("keeps prefetch off in our Link unless a link asks for it", () => {
    const text = readFileSync(join(SRC, "components", "link.tsx"), "utf8");
    expect(text).toMatch(/prefetch\s*=\s*false/);
  });
});
