import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { enterPin } from "./helpers";

// A guest who has waited past the top of the range they were told, on their phone and at the host stand.
// Runs its own copy of the app, so the clock can be moved without touching the other tests. Memory only.
const PORT = Number(process.env.E2E_PORT ?? 3140) + 1;
const BASE = `http://localhost:${PORT}`;
// WRONG_WAIT_SHOTS=docs/screenshots/wrong-wait/after saves a picture of each screen.
const SHOTS = process.env.WRONG_WAIT_SHOTS;

let app: ChildProcess;
let clockFile: string;
let ahead = 0; // minutes the server's clock is ahead of the real one
const setClock = () => {
  const real = Date.now();
  writeFileSync(clockFile, `${real + ahead * 60_000} ${real}`, { flag: ahead ? "r+" : "w" });
};

test.beforeAll(async () => {
  clockFile = join(mkdtempSync(join(tmpdir(), "lineless-wait-")), "clock");
  ahead = 0;
  setClock();
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: {
      ...process.env, NODE_ENV: "production", NODE_OPTIONS: `--require=${join(process.cwd(), "e2e/long-night/clock.cjs")}`, NIGHT_CLOCK: clockFile,
      LINELESS_KEY_PREFIX: "tt-e2e-late", KV_REST_API_URL: "", KV_REST_API_TOKEN: "", UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "",
      OWNER_PIN: "359148", HOST_PIN: "713206", STAFF_PIN: "482915",
    },
    stdio: "ignore",
  });
  await expect(async () => expect((await fetch(`${BASE}/api/r/demo/wait`)).ok).toBe(true)).toPass({ timeout: 40_000 });
});
test.afterAll(() => {
  app.kill(); // only the copy started above
});

const later = (minutes: number) => {
  ahead += minutes;
  setClock();
};
type Spot = { slug: string; pins: { host: string } };
type Guest = { id: string; quotedRange?: { low: number; high: number } };

// Three tables, filled five minutes apart. Then Ana joins and is told about 15–20 min.
async function fullRoom(request: APIRequestContext) {
  const post = async (path: string, data: object, headers = {}) => {
    const answer = await request.post(BASE + path, { data, headers: { "x-forwarded-for": `10.7.0.${Math.floor(Math.random() * 250)}`, ...headers } });
    expect(answer.ok(), path).toBe(true);
    return answer.json();
  };
  const menu = [{ name: "Lemon Soda", price: 4, group: "Drinks", description: "" }];
  const spot: Spot = await post("/api/restaurants", { name: "Late Night", avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: 3 }], menu });
  const host = { "x-host-pin": spot.pins.host };
  const add = async (name: string): Promise<Guest> => (await post(`/api/r/${spot.slug}/parties`, { name, size: 2 })).party;
  for (const tableId of ["T1", "T2", "T3"]) {
    const { id } = await add(`At ${tableId}`);
    await post(`/api/r/${spot.slug}/parties/${id}/seat`, { tableId }, host);
    later(5);
  }
  return { spot, ana: await add("Ana"), add };
}
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}.png` });
}

test("a late guest is told so, keeps their place, and the host sees who is over", async ({ page, context, request }) => {
  const { spot, ana, add } = await fullRoom(request);
  await page.goto(`${BASE}/r/${spot.slug}/status/${ana.id}`);
  await expect(page.getByText("about 15–20 min")).toBeVisible();
  await expect(page.getByText("Longer than we said")).toBeHidden();
  later(25);
  await add("Bo");
  later(5);

  const host = await context.newPage();
  await host.clock.setSystemTime(Date.now() + ahead * 60_000);
  await host.goto(`${BASE}/host/${spot.slug}`);
  await enterPin(host, spot.pins.host);
  const row = (name: string) => host.getByLabel("Parties in line").locator("article").filter({ has: host.getByText(name, { exact: true }) });
  await expect(row("Bo")).toBeVisible();
  await row("Ana").scrollIntoViewIfNeeded();
  await shot(host, "host");
  await page.bringToFront();
  await page.waitForTimeout(2500); // one more look at the server
  await shot(page, "guest");

  await expect(page.getByText("Longer than we said")).toBeVisible();
  await expect(page.getByText("We said 15–20 min.")).toBeVisible();
  await expect(page.getByText("You still have your place in line.")).toBeVisible();
  await expect(page.getByText("#1", { exact: true })).toBeVisible();
  await expect(row("Ana").getByText("10 min over")).toBeVisible();
  await expect(row("Ana").getByText("told 15–20 min")).toBeVisible();
  await expect(row("Bo").getByText(/min over/)).toHaveCount(0);

  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByText("Más de lo que dijimos")).toBeVisible();
  await shot(page, "guest-es");
  for (const screen of [page, host]) {
    expect(await screen.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test("answers from the version before this one never mark anyone late", async ({ page, context, request }) => {
  const { spot, ana } = await fullRoom(request);
  later(30);
  const host = await context.newPage();
  await context.route(/\/api\/r\/[^/]+\/(queue|parties\/[^/]+)$/, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replace(/"overBy":(\d+|null),?/g, "").replace(/,}/g, "}") });
  });
  await page.goto(`${BASE}/r/${spot.slug}/status/${ana.id}`);
  await expect(page.getByText(/^about .* min$/)).toBeVisible();
  await expect(page.getByText("Longer than we said")).toHaveCount(0);
  await host.goto(`${BASE}/host/${spot.slug}`);
  await enterPin(host, spot.pins.host);
  await expect(host.getByLabel("Parties in line").getByText("Ana", { exact: true })).toBeVisible();
  await expect(host.getByText(/min over/)).toHaveCount(0);
});
