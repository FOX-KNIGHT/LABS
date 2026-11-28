import { describe, expect, it } from "vitest";
import { assetUrlsIn, megabytes, savedPath } from "@/lib/client/offline";

describe("saved guides: finding the files a page needs", () => {
  const html = `<link rel="stylesheet" href="/_next/static/chunks/0a1b2c.css"/>
    <script src="/_next/static/chunks/app_saved_page.js" async=""></script>
    <script>self.__next_f.push([1,"I[123,[\\"static/chunks/lazy-viewer.js\\",\\"static/chunks/app_saved_page.js\\"],\\"default\\"]"])</script>
    <link rel="preload" href="/_next/static/media/lato-latin-400-normal.woff2" as="font"/>
    <img src="/parts/sg90.webp"/>`;

  it("reads tags and Next's own data, once each, as /_next/static/ addresses", () => {
    expect(assetUrlsIn(html).sort()).toEqual([
      "/_next/static/chunks/0a1b2c.css",
      "/_next/static/chunks/app_saved_page.js",
      "/_next/static/chunks/lazy-viewer.js",
      "/_next/static/media/lato-latin-400-normal.woff2",
    ]);
  });

  it("finds nothing in a page with no built files", () => {
    expect(assetUrlsIn("<p>static chunks are mentioned in words only</p>")).toEqual([]);
  });

  it("keeps the odd characters a chunk name can have", () => {
    expect(assetUrlsIn(`<script src="/_next/static/chunks/%5Broot%5D_abc~def._.js"></script>`)).toEqual(["/_next/static/chunks/%5Broot%5D_abc~def._.js"]);
  });
});

describe("saved guides: paths and sizes", () => {
  it("has a saved address for the library and for each part", () => {
    expect(savedPath()).toBe("/saved");
    expect(savedPath("hcsr04")).toBe("/saved/hcsr04");
  });
  it("shows sizes in whole megabytes, never 0", () => {
    expect(megabytes(10)).toBe("1 MB");
    expect(megabytes(12.6 * 1048576)).toBe("13 MB");
  });
});
