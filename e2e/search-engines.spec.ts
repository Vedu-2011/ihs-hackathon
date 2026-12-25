import { expect, test, type Page } from "@playwright/test";
import { DEMO_PINS, enterPin, joinLine, openNewRestaurant } from "./helpers";

const SITE = "https://getlineless.vercel.app";
const PUBLIC = { "/": SITE, "/start": `${SITE}/start`, "/then-and-now": `${SITE}/then-and-now`, "/privacy": `${SITE}/privacy` };

// The page as the server sends it, before any script runs: that is what most scanners and link previews read.
async function sent(page: Page, path: string) {
  const response = await page.request.get(path);
  const html = await response.text();
  const tags = await page.evaluate((source) => {
    const read = (root: ParentNode) => ({
      titles: [...root.querySelectorAll("title")].filter((t) => !t.closest("svg")).map((t) => t.textContent),
      canonicals: [...root.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute("href")),
      metas: [...root.querySelectorAll("meta")].map((m) => [m.getAttribute("name") ?? m.getAttribute("property") ?? "", m.content]),
    });
    const doc = new DOMParser().parseFromString(source, "text/html");
    return { head: read(doc.head), all: read(doc) };
  }, html);
  const meta = (name: string, where: "head" | "all" = "head") => tags[where].metas.filter(([key]) => key === name).map(([, value]) => value);
  return { status: response.status(), ...tags, meta };
}

test("every public page has one canonical link, a title, a description and share tags", async ({ page }) => {
  await page.goto("/");
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const [path, address] of Object.entries(PUBLIC)) {
    // A query, or the Spanish link, is still the same page.
    for (const query of ["", "?lang=es", "?from=somewhere"]) {
      const { status, head, all, meta } = await sent(page, path + query);
      const where = path + query;
      expect(status, where).toBe(200);
      expect(head.canonicals, where).toEqual([address]);
      expect(all.canonicals, where).toHaveLength(1);
      expect(head.titles, where).toHaveLength(1);
      expect(all.titles, where).toHaveLength(1);
      expect(head.titles[0], where).toContain("LineLess");
      expect(meta("description"), where).toHaveLength(1);
      expect(meta("description")[0].length, where).toBeGreaterThan(50);
      expect(meta("og:title"), where).toEqual(head.titles);
      expect(meta("og:description"), where).toEqual(meta("description"));
      expect(meta("og:url"), where).toEqual([address]);
      expect(meta("og:type"), where).toEqual(["website"]);
      expect(meta("og:site_name"), where).toEqual(["LineLess"]);
      expect(meta("twitter:title"), where).toEqual(head.titles);
      expect(meta("og:image"), where).toHaveLength(1);
      expect(meta("twitter:image"), where).toEqual(meta("og:image"));
      const picture = new URL(meta("og:image")[0]);
      expect(picture.origin, where).toBe(SITE);
      expect((await page.request.get(picture.pathname + picture.search)).headers()["content-type"], where).toBe("image/png");
      expect(meta("robots", "all"), where).toEqual([]);
      titles.add(head.titles[0]!);
      descriptions.add(meta("description")[0]);
    }
  }
  expect(titles.size).toBe(4);
  expect(descriptions.size).toBe(4);
});

test("pages about one restaurant or one guest, and missing pages, ask not to be listed", async ({ page }) => {
  await joinLine(page, "demo", "Robin", 2);
  const paths = [new URL(page.url()).pathname, "/r/demo/join", "/r/nowhere/join", "/host/demo", "/staff/demo", "/insights/demo", "/settings/demo", "/sign/demo", "/host/nowhere", "/nothing-here"];
  for (const path of paths) {
    const { all, meta } = await sent(page, path);
    expect(meta("robots", "all").join(), path).toContain("noindex");
    expect(all.canonicals, path).toEqual([]);
  }
});

test("robots.txt and sitemap.xml are there and name only public pages", async ({ page }) => {
  const robots = await page.request.get("/robots.txt");
  expect(robots.headers()["content-type"]).toContain("text/plain");
  expect((await robots.text()).split("\n").filter(Boolean)).toEqual(["User-Agent: *", "Allow: /", `Sitemap: ${SITE}/sitemap.xml`]);
  const map = await page.request.get("/sitemap.xml");
  expect(map.headers()["content-type"]).toContain("xml");
  const addresses = [...(await map.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(addresses).toEqual(Object.values(PUBLIC));
});

test("the privacy page gets its Spanish title, from a link and from inside the app", async ({ page }) => {
  await page.goto("/privacy?lang=es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacidad");
  await page.waitForTimeout(500); // long enough for the title to be put back, if anything did that
  await expect(page).toHaveTitle("Privacidad · LineLess");
  await page.goto("/r/demo/join");
  await page.getByRole("button", { name: "Español" }).click();
  await page.locator("footer").getByRole("link", { name: "Privacidad" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacidad");
  await page.waitForTimeout(500);
  await expect(page).toHaveTitle("Privacidad · LineLess");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page).toHaveTitle("Privacy · LineLess");
});

test("no link inside the site is broken", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.9.4.${Date.now() % 250}` });
  const checked = new Set<string>();
  const broken: string[] = [];
  const todo: string[] = [];

  // Every link, picture, script and style on the page as a visitor sees it.
  async function collect() {
    await page.waitForTimeout(700);
    const from = new URL(page.url()).pathname;
    const { addresses, anchors } = await page.evaluate(() => ({
      addresses: [...document.querySelectorAll('a[href]:not([href^="#"]), link[href], img[src], script[src]')].map((e) => (e as HTMLAnchorElement).href || (e as HTMLImageElement).src),
      anchors: [...document.querySelectorAll('a[href^="#"]')].filter((a) => !document.getElementById(a.getAttribute("href")!.slice(1))).map((a) => a.getAttribute("href")),
    }));
    broken.push(...anchors.map((anchor) => `${from} -> ${anchor}`));
    for (const address of addresses) {
      const url = new URL(address);
      if (url.origin !== new URL(page.url()).origin || checked.has(url.pathname + url.search)) continue;
      checked.add(url.pathname + url.search);
      const response = await page.request.get(url.pathname + url.search);
      const isPage = response.headers()["content-type"]?.includes("text/html");
      if (!response.ok()) broken.push(`${from} -> ${url.pathname} (${response.status()})`);
      else if (isPage) todo.push(url.pathname + url.search);
    }
  }

  // The pages no link leads to: a guest's own page, a new restaurant's PINs, and the signed-in screens.
  await joinLine(page, "demo", "Kai", 2);
  await collect();
  const { slug } = await openNewRestaurant(page, "Alder Test Kitchen");
  await collect();
  await page.goto("/host/demo");
  await enterPin(page, DEMO_PINS.owner);
  await expect(page.getByRole("button", { name: "Add walk-in" })).toBeVisible();
  await collect();
  for (const path of [...Object.keys(PUBLIC), "/sitemap.xml", "/nothing-here", `/host/${slug}`]) {
    await page.goto(path);
    await collect();
  }
  for (let path = todo.shift(); path; path = todo.shift()) {
    await page.goto(path);
    await collect();
    // A link to a restaurant that isn't there still answers 200, so look at the words too.
    if (await page.getByText(/Restaurant not found|No encontramos/).count()) broken.push(`${path} says the restaurant isn't there`);
  }
  expect(broken).toEqual([]);
  for (const path of ["/privacy", "/start", "/then-and-now", "/host/demo", "/staff/demo", "/insights/demo", `/settings/${slug}`, `/sign/${slug}`, "/r/demo/join"]) {
    expect([...checked], path).toContain(path);
  }
});
