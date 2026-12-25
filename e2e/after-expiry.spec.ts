import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { startStandIn, type StandIn } from "../test-support/redis-stand-in";
import { DEMO_PINS, enterPin } from "./helpers";

// The screens after guest records have deleted themselves: 25 hours on for the demo, 31 days for a normal
// restaurant. The tables record still names those guests. Runs its own copy of the app with a local stand-in
// for the database, both on a clock that can be moved.
const PORT = Number(process.env.E2E_PORT ?? 3140) + 2;
const BASE = `http://localhost:${PORT}`;
const HOUR = 60 * 60_000;

let app: ChildProcess;
let db: StandIn;
let clockFile: string;
let ahead = 0;
const now = () => Date.now() + ahead;
const setClock = (flag: "w" | "r+") => {
  const real = Date.now();
  writeFileSync(clockFile, `${real + ahead} ${real}`, { flag });
};
const later = (ms: number) => {
  ahead += ms;
  setClock("r+");
};

test.beforeAll(async () => {
  ahead = 0;
  clockFile = join(mkdtempSync(join(tmpdir(), "lineless-expiry-")), "clock");
  setClock("w");
  db = await startStandIn(now);
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: {
      ...process.env, NODE_ENV: "production", NODE_OPTIONS: `--require=${join(process.cwd(), "e2e/long-night/clock.cjs")}`, NIGHT_CLOCK: clockFile,
      LINELESS_KEY_PREFIX: "tt-e2e-expiry", KV_REST_API_URL: db.url, KV_REST_API_TOKEN: "local-stand-in", UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "",
      OWNER_PIN: DEMO_PINS.owner, HOST_PIN: DEMO_PINS.host, STAFF_PIN: DEMO_PINS.staff,
    },
    stdio: "ignore",
  });
  await expect(async () => expect((await fetch(`${BASE}/api/r/demo/wait`)).ok).toBe(true)).toPass({ timeout: 40_000 });
});
test.afterAll(async () => {
  app.kill(); // only the copy started above
  await db.close();
});

type Pins = { staff: string; host: string; owner: string };
type Table = { id: string; number: number; seats: number; status: string; partyId: string | null };

async function send<T>(path: string, data: object, pin = ""): Promise<T> {
  const answer = await fetch(`${BASE}/api/${path}`, {
    method: "POST", body: JSON.stringify(data),
    headers: { "Content-Type": "application/json", "x-forwarded-for": `10.6.0.${Math.floor(Math.random() * 250)}`, ...(pin ? { "x-host-pin": pin } : {}) },
  });
  expect(answer.ok, path).toBe(true);
  return answer.json();
}
const tablesOf = async (slug: string, pins: Pins) =>
  ((await (await fetch(`${BASE}/api/r/${slug}/queue`, { headers: { "x-host-pin": pins.host } })).json()) as { tables: Table[] }).tables;

// Two parties sitting and two told a table. Returns their ids and tables, sitting first.
async function busyRoom(slug: string, pins: Pins) {
  const four = (await tablesOf(slug, pins)).filter((t) => t.seats >= 2).slice(0, 4);
  const guests: { id: string; name: string; table: Table }[] = [];
  for (const [i, table] of four.entries()) {
    if (table.status === "occupied") await send(`r/${slug}/tables/${table.id}`, { action: "guests-left" }, pins.staff);
    if (table.status !== "available") await send(`r/${slug}/tables/${table.id}`, { action: "clean" }, pins.staff);
    const name = `Yesterday ${i}`;
    const { party } = await send<{ party: { id: string } }>(`r/${slug}/parties`, { name, size: 2 });
    await send(`r/${slug}/parties/${party.id}/${i < 2 ? "seat" : "notify"}`, { tableId: table.id }, pins.host);
    guests.push({ id: party.id, name, table });
  }
  return guests;
}
const recordsOf = (ids: string[]) =>
  [...db.raw.values].filter(([key, entry]) => ids.some((id) => key.endsWith(`party:${id}`)) && (entry.expiresAt ?? Infinity) > now());

// Anything that went wrong inside the page, or a server answer of 500 and up.
function troubles(page: Page): string[] {
  const seen: string[] = [];
  page.on("pageerror", (error) => seen.push(String(error)));
  page.on("response", (answer) => answer.status() >= 500 && seen.push(`${answer.status()} ${answer.url()}`));
  return seen;
}
const demoCall = async (page: Page) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: "Join the sample line" }).click();
  await page.getByRole("button", { name: "Call me to a table" }).click();
  await expect(page.locator("[data-table-ready]").getByText(/^Table \d+$/)).toBeVisible({ timeout: 10_000 });
};

test("the demo, 25 hours later: host stand, one-tap line, owner page", async ({ page, context }) => {
  const seen = troubles(page);
  await demoCall(page); // yesterday's visit, from this same phone
  const yesterday = page.url();
  const host = await context.newPage();
  const seenByHost = troubles(host);
  const guests = await busyRoom("demo", DEMO_PINS);
  await host.goto(`${BASE}/host/demo`);
  await enterPin(host, DEMO_PINS.host);
  await expect(host.getByText(`Yesterday 2`).first()).toBeVisible();

  later(25 * HOUR);
  expect(recordsOf([...guests.map((g) => g.id), yesterday.split("/").pop()!])).toEqual([]);

  // The tab that was left open, then a fresh one.
  await expect(host.getByText(/Yesterday \d/)).toHaveCount(0, { timeout: 10_000 });
  await host.reload();
  await expect(host.getByRole("heading", { name: "Your room" })).toBeVisible();
  await expect(host.getByText(/Yesterday \d/)).toHaveCount(0);
  const ids = new Set(guests.map((g) => g.id));
  expect((await tablesOf("demo", DEMO_PINS)).filter((t) => ids.has(t.partyId ?? ""))).toEqual([]);

  // Yesterday's own page says it's over; the home page gives the same phone a new spot, and a table.
  await page.goto(yesterday);
  await expect(page.getByText(/couldn.t find|no longer|isn.t in line/i).first()).toBeVisible();
  await demoCall(page);
  expect(page.url()).not.toBe(yesterday);

  await host.goto(`${BASE}/insights/demo`);
  await host.getByRole("button", { name: "Switch PIN" }).click(); // a host PIN can't open the owner page
  await enterPin(host, DEMO_PINS.owner);
  await expect(host.getByText("$2,240").first()).toBeVisible({ timeout: 10_000 });
  expect([...seen, ...seenByHost]).toEqual([]);
});

test("a normal restaurant, 31 days later: tables come free, a new guest is called, the owner page opens", async ({ page, context }) => {
  const seen = troubles(page);
  const menu = [{ name: "Lemon Soda", price: 4, group: "Drinks", description: "" }];
  const { slug, pins } = await send<{ slug: string; pins: Pins }>("restaurants", { name: "Long Month", avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: 4 }], menu });
  const guests = await busyRoom(slug, pins);

  later(31 * 24 * HOUR);
  expect(recordsOf(guests.map((g) => g.id))).toEqual([]);

  const staff = await context.newPage();
  await staff.goto(`${BASE}/staff/${slug}`);
  await enterPin(staff, pins.staff);
  // Held for someone who is gone: free by itself. Seated: still taken until the staff says they left.
  await expect(staff.getByRole("group", { name: /ready$/ })).toHaveCount(2);
  for (const { table } of guests.slice(0, 2)) {
    await staff.getByRole("button", { name: new RegExp(`^Table ${table.number}, .*occupied`) }).click();
    await staff.getByRole("button", { name: "Yes, guests left" }).click();
    await staff.getByRole("button", { name: new RegExp(`^Table ${table.number}, .*Mark clean`) }).click();
    await expect(staff.getByRole("group", { name: new RegExp(`^Table ${table.number}, .*ready$`) })).toBeVisible();
  }

  const { party } = await send<{ party: { id: string } }>(`r/${slug}/parties`, { name: "Newcomer", size: 2 });
  await page.goto(`${BASE}/host/${slug}`);
  await enterPin(page, pins.host);
  await page.getByRole("button", { name: /^Newcomer/ }).first().click();
  await page.getByRole("button", { name: /^Put Newcomer at Table/ }).first().click();
  await page.getByRole("button", { name: /ready and hold it/i }).click();
  await staff.goto(`${BASE}/r/${slug}/status/${party.id}`);
  await expect(staff.getByText(/table is ready/i).first()).toBeVisible({ timeout: 10_000 });

  // A real restaurant never had a sample week: its owner page counts only the newcomer.
  await page.goto(`${BASE}/insights/${slug}`);
  await page.getByRole("button", { name: "Switch PIN" }).click(); // a host PIN can't open the owner page
  await enterPin(page, pins.owner);
  await expect(page.getByText("Not enough data yet")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/^1 party in the last 7 days so far/)).toBeVisible();
  expect(seen).toEqual([]);
});

test("a restaurant that never uses its table map, 31 days later: the join page gives a wait, not a free table", async ({ page }) => {
  const seen = troubles(page);
  const { slug, pins } = await send<{ slug: string; pins: Pins }>("restaurants", { name: "Bar Seats", avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: 4 }], menu: [] });
  const free = page.getByText("A table is free now");
  const wait = page.getByText(/^Current wait: about \d+/);
  const seat = async (name: string, body: object) => {
    const { party } = await send<{ party: { id: string } }>(`r/${slug}/parties`, { name, size: 2 });
    await send(`r/${slug}/parties/${party.id}/seat`, body, pins.host);
    return party.id;
  };
  await page.goto(`${BASE}/r/${slug}/join`);
  await expect(free).toBeVisible(); // new: nobody has sat down yet

  const guest = await seat("At The Bar", {});
  later(31 * 24 * HOUR);
  expect(recordsOf([guest])).toEqual([]);
  await page.reload();
  await expect(wait).toBeVisible();
  await expect(free).toHaveCount(0);

  await seat("At A Table", { tableId: (await tablesOf(slug, pins))[0].id });
  await page.reload();
  await expect(free).toBeVisible();
  expect(seen).toEqual([]);
});
