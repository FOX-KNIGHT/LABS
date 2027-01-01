import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "src");
const ENV_EXAMPLE = join(__dirname, "..", ".env.example");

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

  it("keeps all .env.example keys empty so secrets are never committed", () => {
    const lines = readFileSync(ENV_EXAMPLE, "utf8").split(/\r?\n/);
    const filled = lines
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#"))
      .filter((line) => !/^[A-Z0-9_]+=$/.test(line));
    expect(filled).toEqual([]);
  });
});
