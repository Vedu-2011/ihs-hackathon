import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { enterPin, joinLine } from "./helpers";

// Attacks and odd moments, seen the way a guest or a host would see them. Local server only.

type Spot = { slug: string; name: string; pins: { staff: string; host: string; owner: string } };
let ips = 0;
const freshIp = () => `10.7.${process.pid % 250}.${++ips}`;

async function open(request: APIRequestContext, name: string, menu: unknown[] = []): Promise<Spot> {
  const response = await request.post("/api/restaurants", {
    headers: { "x-forwarded-for": freshIp() },
    data: { name, avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: 3 }], menu },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

async function hostScreen(page: Page, spot: Spot, pin = spot.pins.host) {
  await page.goto(`/host/${spot.slug}`);
  await enterPin(page, pin);
  await expect(page.getByLabel("Parties in line")).toBeVisible();
}

const inLine = async (request: APIRequestContext, spot: Spot) =>
  (await (await request.get(`/api/r/${spot.slug}/queue`, { headers: { "x-host-pin": spot.pins.host } })).json()).parties as { id: string; name: string; status: string }[];

test("script tags in every name show as plain text and never run", async ({ browser, request }) => {
  const evil = "<img src=x onerror=boom()>";
  const spot = await open(request, `${evil}</script><script>boom()</script>`, [{ name: evil, price: 4, group: "Drinks", description: "<script>boom()</script>" }]);
  const context = await browser.newContext();
  let ran = 0;
  await context.exposeFunction("boom", () => void ran++);
  const page = await context.newPage();
  await joinLine(page, spot.slug, evil, 2);
  await expect(page.getByText(evil).first()).toBeVisible();
  await hostScreen(page, spot, spot.pins.owner); // stays signed in for the pages below
  await expect(page.getByLabel("Parties in line").getByText(evil)).toBeVisible();
  for (const path of ["staff", "sign", "settings", "insights"]) {
    await page.goto(`/${path}/${spot.slug}`);
    // The restaurant's name is on screen, tags and all.
    if (path === "settings") await expect(page.getByLabel("Restaurant name")).toHaveValue(spot.name);
    else await expect(page.getByText(spot.name).first()).toBeVisible();
  }
  expect(await page.evaluate(() => document.querySelectorAll("img[src='x']").length)).toBe(0);
  expect(ran).toBe(0);
  await context.close();
});

test("a double tap joins once, and a closed tab finds its spot again", async ({ browser, request }) => {
  const spot = await open(request, "Double Tap Diner");
  const phone = await browser.newContext();
  const tab = await phone.newPage();
  await tab.goto(`/r/${spot.slug}/join`);
  await tab.getByLabel("Your name").fill("Ana");
  await tab.getByRole("button", { name: "Join the line" }).dblclick();
  await expect(tab).toHaveURL(new RegExp(`/r/${spot.slug}/status/`));
  const url = tab.url();
  const parties = await inLine(request, spot);
  expect(parties.map((p) => p.name)).toEqual(["Ana"]);

  // The tab is closed; the host calls them; the same phone scans the code again.
  await tab.close();
  const notified = await request.post(`/api/r/${spot.slug}/parties/${parties[0].id}/notify`, { headers: { "x-host-pin": spot.pins.host }, data: { tableId: "T1" } });
  expect(notified.status()).toBe(200);
  const again = await phone.newPage();
  await again.goto(`/r/${spot.slug}/join`);
  await expect(again.getByText("Ana")).toBeVisible();
  await again.goto(url);
  await expect(again.getByText("Your table is ready!")).toBeVisible();
  await phone.close();
});

test("two hosts, one party, a double tap each: seated once, no crash", async ({ browser, request }) => {
  const spot = await open(request, "Two Hosts Tavern");
  const joined = await request.post(`/api/r/${spot.slug}/parties`, { data: { name: "Ben", size: 2 } });
  const { party } = await joined.json();
  await request.post(`/api/r/${spot.slug}/parties/${party.id}/notify`, { headers: { "x-host-pin": spot.pins.host }, data: { tableId: "T1" } });
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  const hosts = await Promise.all(contexts.map((c) => c.newPage()));
  await Promise.all(hosts.map((page) => hostScreen(page, spot)));
  const buttons = hosts.map((page) => page.getByLabel("Parties in line").getByRole("button", { name: "Seated" }));
  await Promise.all(buttons.map((b) => expect(b).toBeVisible()));
  await Promise.all(buttons.map((b) => b.dblclick({ noWaitAfter: true }).catch(() => {})));
  for (const page of hosts) {
    await expect(page.getByLabel("Parties in line").getByText("Ben")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByText(/Application error|Unhandled/)).toHaveCount(0);
  }
  const { tables } = await (await request.get(`/api/r/${spot.slug}/tables`, { headers: { "x-host-pin": spot.pins.host } })).json();
  expect(tables.filter((t: { status: string }) => t.status === "occupied")).toHaveLength(1);
  await Promise.all(contexts.map((c) => c.close()));
});

test("loops are stopped with a friendly message", async ({ browser, request }) => {
  const spot = await open(request, "Loop Lounge");
  const ip = freshIp();
  const phone = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
  const joins = await Promise.all(
    Array.from({ length: 100 }, () => request.post(`/api/r/${spot.slug}/parties`, { headers: { "x-forwarded-for": ip }, data: { name: "Loop", size: 2 } })),
  );
  expect(joins.filter((r) => r.status() === 201)).toHaveLength(60);
  expect(joins.filter((r) => r.status() === 429)).toHaveLength(40);
  const page = await phone.newPage();
  await page.goto(`/r/${spot.slug}/join`);
  await page.getByLabel("Your name").fill("Cy");
  await page.getByRole("button", { name: "Join the line" }).click();
  await expect(page.getByText("A lot of parties just joined from this Wi-Fi. Please ask the host to add you.")).toBeVisible();

  const wrong = ["111111", "222222", "333333", "444444"].find((pin) => !Object.values(spot.pins).includes(pin))!;
  const guesses = await Promise.all(
    Array.from({ length: 40 }, () => request.get(`/api/r/${spot.slug}/session`, { headers: { "x-forwarded-for": ip, "x-host-pin": wrong } })),
  );
  expect(guesses.filter((r) => r.status() === 401)).toHaveLength(10);
  expect(guesses.filter((r) => r.status() === 429)).toHaveLength(30);
  await page.goto(`/host/${spot.slug}`);
  await enterPin(page, wrong);
  await expect(page.getByText(/Too many wrong PINs/)).toBeVisible();
  await phone.close();
});

test("odd links show a friendly page, not a crash", async ({ page, request }) => {
  const spot = await open(request, "Odd Link Cafe");
  for (const id of ["__proto__", "%3Cscript%3E", "..%2F..%2Fqueue", "x".repeat(1500), "%F0%9F%92%A5", "null"]) {
    const response = await page.goto(`/r/${spot.slug}/status/${id}`);
    expect(response!.status(), id).toBeLessThan(500);
    await expect(page.getByText("We couldn't find your spot")).toBeVisible();
    const api = await request.get(`/api/r/${spot.slug}/parties/${id}`);
    expect(api.status(), id).toBe(404);
    const manifest = await request.get(`/r/${spot.slug}/status/${id}/manifest.webmanifest`);
    expect(manifest.status(), id).toBeLessThan(500);
  }
  for (const slug of ["__proto__", "no-such-place", "%3Cscript%3E", "x".repeat(1500), "DEMO"]) {
    for (const path of [`/r/${slug}/join`, `/host/${slug}`, `/sign/${slug}`]) {
      const response = await page.goto(path);
      expect(response!.status(), path).toBeLessThan(500);
      await expect(page.getByText(/Application error|Internal Server Error/)).toHaveCount(0);
    }
  }
});

test("a party whose table was removed: the host gets to pick another one", async ({ page, request }) => {
  const spot = await open(request, "Gone Table Grill");
  const { party } = await (await request.post(`/api/r/${spot.slug}/parties`, { data: { name: "Dee", size: 2 } })).json();
  await request.post(`/api/r/${spot.slug}/parties/${party.id}/notify`, { headers: { "x-host-pin": spot.pins.host }, data: { tableId: "T3" } });
  // Stands in for a settings save in that same moment: the host's screen no longer has Table 3.
  await page.route("**/queue", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ response, json: data.tables ? { ...data, tables: data.tables.filter((t: { id: string }) => t.id !== "T3") } : data });
  });
  await hostScreen(page, spot);
  await page.getByLabel("Parties in line").getByRole("button", { name: "Seated" }).click();
  await expect(page.getByRole("dialog")).toContainText("Table 1");
});
