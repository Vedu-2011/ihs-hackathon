import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { enterPin, joinLine } from "./helpers";

// The strict review of Dec 24, 2026 (docs/STRICT-REVIEW.md), seen on the screens. Local server only.

type Spot = { slug: string; pins: { staff: string; host: string; owner: string } };
type Entry = { id: string; name: string; size: number; status: string; tableId?: string | null };
let ips = 0;
const freshIp = () => `10.6.${process.pid % 250}.${++ips}`;

async function open(request: APIRequestContext, name: string): Promise<Spot> {
  const menu = [{ name: "Lemon Soda with Mint", price: 4, group: "Drinks", description: "Fresh mint, plenty of ice" }];
  const response = await request.post("/api/restaurants", {
    headers: { "x-forwarded-for": freshIp() },
    data: { name, avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: 6 }], menu },
  });
  expect(response.status()).toBe(201);
  return response.json();
}
const join = async (request: APIRequestContext, spot: Spot, name: string, size = 2): Promise<Entry> =>
  (await (await request.post(`/api/r/${spot.slug}/parties`, { headers: { "x-forwarded-for": freshIp() }, data: { name, size } })).json()).party;
const inLine = async (request: APIRequestContext, spot: Spot): Promise<Entry[]> =>
  (await (await request.get(`/api/r/${spot.slug}/queue`, { headers: { "x-host-pin": spot.pins.host } })).json()).parties;
async function hostScreen(page: Page, spot: Spot) {
  await page.goto(`/host/${spot.slug}`);
  await enterPin(page, spot.pins.host);
  await expect(page.getByLabel("Parties in line")).toBeVisible();
}

// The server does the work, but its answer never reaches the phone.
async function loseAnswers(page: Page, url: string, times = 1) {
  let left = times;
  await page.route(url, async (route: Route) => {
    if (route.request().method() !== "POST" || left <= 0) return route.fallback();
    left--;
    await route.fetch();
    await route.abort("connectionreset");
  });
}

test("a guest whose join answer is lost taps again and has one place", async ({ page, request }) => {
  const spot = await open(request, "Lost Join");
  await loseAnswers(page, "**/parties");
  await page.goto(`/r/${spot.slug}/join`);
  await page.getByLabel("Your name").fill("Ana");
  const button = page.getByRole("button", { name: "Join the line" });
  await button.click();
  await expect(page.getByText("Couldn't reach the restaurant.")).toBeVisible();
  await button.click();
  await expect(page).toHaveURL(new RegExp(`/r/${spot.slug}/status/`));
  expect((await inLine(request, spot)).map((p) => p.name)).toEqual(["Ana"]);
});

test("the same after the guest reloads the page and fixes the party size", async ({ page, request }) => {
  const spot = await open(request, "Lost Join Reload");
  await loseAnswers(page, "**/parties");
  await page.goto(`/r/${spot.slug}/join`);
  await page.getByLabel("Your name").fill("Ana");
  await page.getByRole("button", { name: "Join the line" }).click();
  await expect(page.getByText("Couldn't reach the restaurant.")).toBeVisible();
  await page.reload();
  await page.getByLabel("Your name").fill("Ana");
  await page.getByRole("button", { name: "Party of 4", exact: true }).click();
  await page.getByRole("button", { name: "Join the line" }).click();
  await expect(page).toHaveURL(new RegExp(`/r/${spot.slug}/status/`));
  expect((await inLine(request, spot)).map((p) => [p.name, p.size])).toEqual([["Ana", 4]]);
});

test("a walk-in whose answer is lost is added once, and the next walk-in is a new party", async ({ page, request }) => {
  const spot = await open(request, "Lost Walk-in");
  await hostScreen(page, spot);
  await loseAnswers(page, "**/walk-ins");
  const add = async (name: string) => {
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Add to the line" }).click();
  };
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await add("Bo");
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await add("Bo");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await add("Cy");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect((await inLine(request, spot)).map((p) => p.name)).toEqual(["Bo", "Cy"]);
});

test("a walk-in whose answer is lost, then another party in the same box: both are in line", async ({ page, request }) => {
  const spot = await open(request, "Lost Then Next");
  await hostScreen(page, spot);
  await loseAnswers(page, "**/walk-ins");
  const add = async (name: string) => {
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Add to the line" }).click();
  };
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await add("Sam");
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await add("Lee");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect((await inLine(request, spot)).map((p) => p.name)).toEqual(["Sam", "Lee"]);
});

test("a walk-in whose answer is lost, then Cancel and the same party again: added once", async ({ page, request }) => {
  const spot = await open(request, "Lost Then Cancel");
  await hostScreen(page, spot);
  await loseAnswers(page, "**/walk-ins");
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sam");
  await page.getByRole("button", { name: "Add to the line" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sam");
  await page.getByRole("button", { name: "Add to the line" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await inLine(request, spot)).toHaveLength(1);
});

test("a walk-in whose answer is lost, box left open, tried again 5 minutes later: added once", async ({ page, request }) => {
  const spot = await open(request, "Lost Then Slow");
  await hostScreen(page, spot);
  await loseAnswers(page, "**/walk-ins");
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sam");
  await page.getByRole("button", { name: "Add to the line" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await page.clock.setSystemTime(Date.now() + 5 * 60_000);
  await page.getByRole("button", { name: "Add to the line" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await inLine(request, spot)).toHaveLength(1);
});

test("the join page open in two tabs gives one phone one place", async ({ page, request }) => {
  const spot = await open(request, "Two Tabs");
  const second = await page.context().newPage();
  await second.goto(`/r/${spot.slug}/join`);
  await expect(second.getByText(/ahead|first in line/i).first()).toBeVisible();
  await joinLine(page, spot.slug, "Ana", 2);
  await second.getByLabel("Your name").fill("Ana");
  await second.getByRole("button", { name: "Join the line" }).click();
  await expect(second.getByRole("heading", { name: "You're already in line" })).toBeVisible();
  expect(await inLine(request, spot)).toHaveLength(1);
});

test("a slow second look at the old spot never undoes 'Join as a different party'", async ({ page, request }) => {
  const spot = await open(request, "Slow Look");
  await joinLine(page, spot.slug, "Ana", 2);
  // The first look is answered after 2 seconds. A second look, if the page sends one, after 5.
  let looks = 0;
  await page.route("**/parties/*", async (route) => {
    const wait = ++looks === 1 ? 2000 : 5000;
    const answer = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, wait));
    await route.fulfill({ response: answer }).catch(() => {});
  });
  await page.goto(`/r/${spot.slug}/join`);
  await page.getByRole("button", { name: "Join as a different party" }).click({ timeout: 15_000 });
  await page.getByLabel("Your name").fill("Bo");
  await page.waitForTimeout(6000);
  await expect(page.getByLabel("Your name")).toHaveValue("Bo");
});

test("a guest already in line is not offered a second place when their spot can't be loaded", async ({ page, request }) => {
  const spot = await open(request, "Lost Lookup");
  await joinLine(page, spot.slug, "Ana", 2);
  let blocked = true;
  await page.route("**/parties/*", (route) => (blocked ? route.abort("connectionreset") : route.fallback()));
  await page.goto(`/r/${spot.slug}/join`);
  await page.getByLabel("Your name").fill("Ana");
  await page.getByRole("button", { name: "Join the line" }).click();
  await page.waitForTimeout(1000);
  expect(await inLine(request, spot)).toHaveLength(1);
  blocked = false; // the network is back: the page finds their spot by itself
  await expect(page.getByRole("heading", { name: "You're already in line" })).toBeVisible({ timeout: 8000 });
});

test("a slow old answer never puts the old line back on the host's screen", async ({ page, request }) => {
  const spot = await open(request, "Slow Poll");
  await join(request, spot, "Ana");
  await hostScreen(page, spot);
  const line = page.getByLabel("Parties in line");
  await expect(line.getByText("Ana", { exact: true })).toBeVisible();
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let held = false;
  await page.route("**/queue", async (route) => {
    if (held) return route.fallback();
    held = true;
    const old = await route.fetch();
    await released;
    await route.fulfill({ response: old });
  });
  await expect.poll(() => held).toBe(true);
  await line.getByRole("button", { name: "Notify" }).click();
  await expect(line.getByText(/^Notified/)).toBeVisible();
  // Watch every change on the page, so a quick flash back counts too.
  await page.evaluate(() => {
    const seen = window as unknown as { wentBack: boolean };
    seen.wentBack = false;
    const back = () => [...document.querySelectorAll("button")].some((b) => b.textContent === "Notify");
    new MutationObserver(() => (seen.wentBack ||= back())).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  release();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { wentBack: boolean }).wentBack)).toBe(false);
});

test("a dropped connection keeps the typed PIN, a wrong PIN is cleared", async ({ page, request }) => {
  const spot = await open(request, "Lost Pin");
  await page.goto(`/host/${spot.slug}`);
  await page.route("**/session", (route) => route.abort("connectionreset"));
  await enterPin(page, spot.pins.host);
  await expect(page.getByText("Couldn't reach the restaurant.")).toBeVisible();
  await expect(page.getByPlaceholder("000000")).toHaveValue(spot.pins.host);
  await page.unroute("**/session");
  await enterPin(page, "00000001");
  await expect(page.getByPlaceholder("000000")).toHaveValue("");
});

test("Remove asks first, so one slip can't lose a guest", async ({ page, request }) => {
  const spot = await open(request, "One Slip");
  await join(request, spot, "Ana");
  await hostScreen(page, spot);
  await page.getByLabel("Parties in line").getByRole("button", { name: "Remove" }).click();
  await page.waitForTimeout(800);
  expect(await inLine(request, spot)).toHaveLength(1);
  const box = page.getByRole("alertdialog");
  await box.getByRole("button", { name: "Keep in line" }).click();
  await expect(box).toBeHidden();
  expect(await inLine(request, spot)).toHaveLength(1);
  await page.getByLabel("Parties in line").getByRole("button", { name: "Remove" }).click();
  await box.getByRole("button", { name: "Yes, remove" }).click();
  await expect(box).toBeHidden();
  expect(await inLine(request, spot)).toHaveLength(0);
});

// Words cut off or pushed past the edge, and buttons whose label doesn't fit.
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const bad: string[] = [];
    if (document.documentElement.scrollWidth > width) bad.push(`page scrolls sideways: ${document.documentElement.scrollWidth}`);
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const box = el.getBoundingClientRect();
      const words = el.textContent?.trim().slice(0, 40);
      if (!words || box.width < 2 || box.height < 2 || el.closest("svg, .sr-only")) continue;
      // A box that is made to scroll sideways may hold wider things.
      let scroller: HTMLElement | null = el.parentElement;
      while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
      if (!scroller && (box.right > width + 1 || box.left < -1)) bad.push(`past the edge: <${el.tagName}> ${words}`);
      if (el.matches("button, a, [role=button]") && el.scrollWidth > el.clientWidth + 1 && el.clientWidth) bad.push(`doesn't fit: <${el.tagName}> ${words}`);
    }
    // A word or a price broken in the middle, like "$23.5" over "0". Web addresses may break.
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode as Text;
      if (!node.parentElement?.checkVisibility() || node.parentElement.closest("svg, .sr-only, script, style")) continue;
      for (const found of node.data.matchAll(/[^\s\-–—/]+/g)) {
        const word = document.createRange();
        word.setStart(node, found.index);
        word.setEnd(node, found.index + found[0].length);
        if (new Set([...word.getClientRects()].map((r) => Math.round(r.top))).size > 1) bad.push(`broken in the middle: ${found[0]}`);
      }
    }
    return [...new Set(bad)];
  });

test("every screen fits a phone 320 wide", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 640 });
  const spot = await open(request, "The Long Name Kitchen and Garden");
  const bad: Record<string, string[]> = {};
  const look = async (name: string) => {
    await page.waitForTimeout(400);
    const found = await tooWide(page);
    if (found.length) bad[name] = found;
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name.replaceAll(" ", "-")}.png`, fullPage: true });
  };
  for (const [name, path] of [["home", "/"], ["then and now", "/then-and-now"], ["start", "/start"], ["join", `/r/${spot.slug}/join`]]) {
    await page.goto(path);
    await look(name);
  }
  await page.goto("/start");
  await page.getByLabel("Restaurant name").fill("Small Phone Cafe");
  await page.getByRole("button", { name: "Next" }).click();
  await look("start tables");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Add an item" }).click();
  await look("start menu");
  await joinLine(page, spot.slug, "Maximiliana Alexandra", 4);
  await look("status waiting");
  const statusUrl = page.url();
  const [guest] = await inLine(request, spot);
  await join(request, spot, "Bo");
  await request.post(`/api/r/${spot.slug}/parties/${guest.id}/notify`, { headers: { "x-host-pin": spot.pins.host }, data: { tableId: "T1" } });
  await page.goto(statusUrl);
  await look("status called");
  await page.goto(`/host/${spot.slug}`);
  await look("pin");
  await enterPin(page, spot.pins.owner);
  await expect(page.getByLabel("Parties in line")).toBeVisible();
  await look("host");
  await page.getByRole("button", { name: "Add walk-in" }).click();
  await look("host walk-in");
  // On a phone 568 tall, too: the whole box can be reached.
  await page.setViewportSize({ width: 320, height: 568 });
  const title = await page.getByRole("dialog").boundingBox();
  if (!title || title.y < 0) bad["host walk-in, 568 tall"] = [`starts above the screen: ${title?.y}`];
  await page.setViewportSize({ width: 320, height: 640 });
  await page.keyboard.press("Escape");
  await page.getByLabel("Parties in line").getByRole("button", { name: "Seated" }).last().click();
  await look("host which table");
  await page.keyboard.press("Escape");
  for (const path of ["staff", "sign", "settings", "insights"]) {
    await page.goto(`/${path}/${spot.slug}`);
    await look(path);
  }
  await page.goto("/insights/demo");
  await look("insights demo pin");
  await enterPin(page, "359148");
  await look("insights demo");
  const broken = await page.getByRole("columnheader").evaluateAll((els) =>
    els.filter((el) => {
      const words = document.createRange();
      words.selectNodeContents(el);
      return new Set([...words.getClientRects()].map((r) => Math.round(r.top))).size > 1;
    }).map((el) => el.textContent),
  );
  if (broken.length) bad["insights hours"] = [`on two lines: ${broken.join(", ")}`];
  expect(bad).toEqual({});
});

for (const width of [320, 375]) {
  test(`a busy night's pre-order total stays in one piece, ${width} wide`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 640 });
    const spot = await open(request, "Busy Night");
    await join(request, spot, "Ana");
    // The real answer, with the numbers of a busy night.
    await page.route("**/queue", async (route) => {
      const answer = await route.fetch();
      const body = await answer.json();
      if (!body.stats) return route.fulfill({ response: answer });
      Object.assign(body.stats, { waitingNow: 24, avgWaitMinutes: 104, walkaways: 12, lostRevenue: 1260, preorderRevenue: 1234.5 });
      await route.fulfill({ response: answer, json: body });
    });
    await hostScreen(page, spot);
    await expect(page.getByText("$1,234.50")).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/busy-night-${width}.png` });
    expect(await tooWide(page)).toEqual([]);
  });
}
