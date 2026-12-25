import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { PUBLIC_PAGES, SITE_URL } from "./site";

describe("robots.txt and sitemap.xml", () => {
  it("robots.txt names the sitemap and lists no private paths", () => {
    expect(robots()).toEqual({ rules: { userAgent: "*", allow: "/" }, sitemap: "https://getlineless.vercel.app/sitemap.xml" });
  });

  it("the sitemap has the public pages and nothing else", () => {
    expect(sitemap().map(({ url }) => url)).toEqual([
      "https://getlineless.vercel.app",
      "https://getlineless.vercel.app/start",
      "https://getlineless.vercel.app/then-and-now",
      "https://getlineless.vercel.app/privacy",
    ]);
    expect(SITE_URL).toBe("https://getlineless.vercel.app");
  });

  it("knows every page that isn't about one restaurant or one guest", () => {
    const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" })
      .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes("["))
      .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`);
    expect(pages.sort()).toEqual([...PUBLIC_PAGES].sort());
  });

  it("every page about one restaurant or one guest asks not to be listed", () => {
    const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" }).filter((file) => file.includes("[") && /\/page\.tsx$/.test(file));
    expect(pages.length).toBeGreaterThanOrEqual(7);
    for (const file of pages) expect(readFileSync(`src/app/${file}`, "utf8"), file).toContain("robots: NOINDEX");
  });
});
