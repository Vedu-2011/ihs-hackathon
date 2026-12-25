// What is left once guest records have deleted themselves (demo: a day after joining, other restaurants:
// 30 days). The tables record has no end, so it still names guests nobody knows anymore.
// The real Upstash client talks to test-support/redis-stand-in.ts, and both follow the same moved clock.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startStandIn, type StandIn } from "../../test-support/redis-stand-in";
import { loadRoutes, type Spot } from "../../test-support/routes";
import type { Party } from "./party";
import type { TableView } from "./tables";
import type { LineEntry } from "./wait";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const DEMO: Spot = { slug: "demo", pins: { staff: "482915", host: "713206", owner: "359148" } };

let db: StandIn;
let r: Awaited<ReturnType<typeof loadRoutes>>;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  db = await startStandIn(() => Date.now());
  vi.stubEnv("KV_REST_API_URL", db.url);
  vi.stubEnv("KV_REST_API_TOKEN", "local-stand-in");
  r = await loadRoutes();
});
beforeEach(() => {
  db.raw.values.clear();
  db.raw.sets.clear();
  db.raw.setEnds.clear();
  vi.setSystemTime(Date.now() + HOUR); // every per-minute count starts over
});
afterAll(async () => {
  vi.useRealTimers();
  await db.close();
});

const jump = (ms: number) => vi.setSystemTime(Date.now() + ms);
const recordOf = (id: string) => [...db.raw.values].find(([key, entry]) => key.endsWith(`party:${id}`) && (entry.expiresAt ?? Infinity) > Date.now());
const savedTables = (slug: string) => JSON.parse(db.raw.values.get(`tt-test:tables:${slug}`)!.value) as Record<string, TableView>;

async function ok<T>(answer: Promise<Response>): Promise<T> {
  const response = await answer;
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBeLessThan(300);
  return body as T;
}
const hostStand = (spot: Spot) => ok<{ parties: LineEntry[]; tables: TableView[] }>(r.call("GET queue", spot.slug, { pin: spot.pins.host }));
const staffTap = (spot: Spot, tableId: string, action: "guests-left" | "clean") =>
  ok(r.call("POST table", spot.slug, { pin: spot.pins.staff, tableId, body: { action } }));

// Three parties sitting, three told a table and not there yet. Returns all six.
async function busyRoom(spot: Spot): Promise<{ seated: Party[]; held: Party[] }> {
  const { tables } = await hostStand(spot);
  const six = tables.filter((t) => t.seats >= 2).slice(0, 6);
  for (const table of six) {
    if (table.status === "occupied") await staffTap(spot, table.id, "guests-left");
    if (table.status !== "available") await staffTap(spot, table.id, "clean");
  }
  const guests: Party[] = [];
  for (const [i, table] of six.entries()) {
    const guest = await r.join(spot.slug, `Made Up ${i}`, 2);
    const route = i < 3 ? "POST seat" : "POST notify";
    await ok(r.call(route, spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: table.id } }));
    guests.push(guest);
  }
  const saved = Object.values(savedTables(spot.slug));
  for (const g of guests.slice(0, 3)) expect(saved.some((t) => t.status === "occupied" && t.partyId === g.id)).toBe(true);
  for (const g of guests.slice(3)) expect(saved.some((t) => t.status === "available" && t.heldFor === g.id)).toBe(true);
  return { seated: guests.slice(0, 3), held: guests.slice(3) };
}

const expectGone = (guests: Party[]) => guests.forEach((g) => expect(recordOf(g.id)).toBeUndefined());

// Every table still named after someone who is gone is free, or free after the staff's two taps.
async function everyTableComesFree(spot: Spot, guests: Party[]) {
  const gone = new Set(guests.map((g) => g.id));
  const { parties, tables } = await hostStand(spot);
  expect(parties.filter((p) => gone.has(p.id))).toEqual([]);
  for (const table of tables) {
    expect(gone.has(table.reservedFor?.partyId ?? "")).toBe(false);
    if (table.status === "occupied") await staffTap(spot, table.id, "guests-left");
    if (table.status !== "available") await staffTap(spot, table.id, "clean");
  }
  for (const table of (await hostStand(spot)).tables) expect([table.status, table.reservedFor], table.id).toEqual(["available", null]);
}

async function fortyOnOneWifi(slug: string) {
  const answers = await Promise.all(Array.from({ length: 40 }, (_, i) => r.call("POST join", slug, { ip: "10.44.0.1", body: { name: `Guest ${i}`, size: 2 } })));
  expect(answers.map((a) => a.status)).toEqual(Array(40).fill(201));
}

describe("the demo, 25 hours later", () => {
  const visit = (ip: string, partyId?: string) => ok<{ party: Party }>(r.call("POST sample-join", "demo", { ip, body: { partyId } }));
  const callMe = (id: string) => ok<{ party: Party }>(r.call("POST sample-call", "demo", { id }));

  it("the host stand opens and every table comes free", async () => {
    const { seated, held } = await busyRoom(DEMO);
    jump(25 * HOUR);
    expectGone([...seated, ...held]);
    await everyTableComesFree(DEMO, [...seated, ...held]);
  });

  it("the same when Reset demo was just pressed, so the floor isn't started over by itself", async () => {
    const { seated, held } = await busyRoom(DEMO);
    const { keepLineEmpty } = await import("./sample-line");
    jump(25 * HOUR);
    await keepLineEmpty("demo");
    const { tables } = await hostStand(DEMO);
    for (const g of seated) expect(tables.find((t) => t.partyId === g.id)?.status).toBe("occupied"); // still named after them
    await everyTableComesFree(DEMO, [...seated, ...held]);
  });

  it("one tap joins and one tap calls, before anybody opened another screen", async () => {
    const mine = (await visit("10.45.0.1")).party;
    const { seated, held } = await busyRoom(DEMO);
    jump(25 * HOUR);
    expectGone([mine, ...seated, ...held]);
    const { party } = await visit("10.45.0.1", mine.id); // the phone still remembers yesterday's spot
    expect(party.id).not.toBe(mine.id);
    const called = (await callMe(party.id)).party;
    expect(called.status).toBe("notified");
    expect((await hostStand(DEMO)).tables.find((t) => t.id === called.tableId)?.reservedFor?.partyId).toBe(party.id);
  });

  it("one tap still works when every table is taken or promised to someone who is gone", async () => {
    for (const status of ["occupied", "available"] as const) {
      await hostStand(DEMO);
      const entry = db.raw.values.get("tt-test:tables:demo")!;
      const since = new Date().toISOString();
      const ghosts = Object.keys(JSON.parse(entry.value)).map((id) => {
        const who = `gone${id}`;
        return [id, { status, partyId: status === "occupied" ? who : null, since, heldFor: status === "occupied" ? null : who, heldAt: status === "occupied" ? null : since }];
      });
      jump(25 * HOUR);
      entry.value = JSON.stringify(Object.fromEntries(ghosts));
      const { party } = await visit("10.45.0.2");
      expect((await callMe(party.id)).party.status, status).toBe("notified");
    }
  });

  it("the sample week, the printed PINs, the menu, the tables and 40 guests on one Wi-Fi", async () => {
    const before = await ok<{ insights: { lostRevenue: number } }>(r.call("GET insights", "demo", { pin: DEMO.pins.owner }));
    await fortyOnOneWifi("demo");
    await busyRoom(DEMO);
    for (const ahead of [25 * HOUR, 31 * DAY]) {
      jump(ahead);
      for (const [role, pin] of Object.entries(DEMO.pins)) {
        expect((await ok<{ role: string }>(r.call("GET session", "demo", { pin }))).role).toBe(role);
      }
      const week = await ok<{ includeSample: boolean; insights: { lostRevenue: number } }>(r.call("GET insights", "demo", { pin: DEMO.pins.owner }));
      expect(week.includeSample).toBe(true);
      expect(week.insights.lostRevenue).toBe(before.insights.lostRevenue);
      expect(week.insights.lostRevenue).toBeGreaterThan(0);
      const settings = await ok<{ menu: unknown[] }>(r.call("GET settings", "demo", { pin: DEMO.pins.owner }));
      expect(settings.menu.length).toBeGreaterThan(5);
      expect((await hostStand(DEMO)).tables.length).toBeGreaterThan(5);
      await fortyOnOneWifi("demo");
    }
  });
});

describe("a normal restaurant, 31 days later", () => {
  it("the host stand opens and every table comes free", async () => {
    const spot = await r.open();
    const { seated, held } = await busyRoom(spot);
    jump(31 * DAY);
    expectGone([...seated, ...held]);
    await everyTableComesFree(spot, [...seated, ...held]);
  });

  it("a new guest joins and is called to a table that was held for someone who is gone", async () => {
    const spot = await r.open();
    const { held } = await busyRoom(spot);
    const was = Object.entries(savedTables(spot.slug)).find(([, t]) => t.heldFor === held[0].id)![0];
    jump(31 * DAY);
    const guest = await r.join(spot.slug, "Newcomer", 2);
    await ok(r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: was } }));
    expect((await hostStand(spot)).tables.find((t) => t.id === was)?.reservedFor?.partyId).toBe(guest.id);
    await ok(r.call("POST seat", spot.slug, { pin: spot.pins.host, id: guest.id }));
  });

  it("the old guest's own page says so plainly, and changes nothing", async () => {
    const spot = await r.open();
    const { held } = await busyRoom(spot);
    jump(31 * DAY);
    const tables = savedTables(spot.slug);
    for (const route of ["GET party", "POST leave"]) {
      const answer = await r.call(route, spot.slug, { id: held[0].id });
      expect(answer.status).toBe(404);
      expect((await answer.json()).error).toMatch(/couldn't find/);
    }
    expect(savedTables(spot.slug)).toEqual(tables);
    expect((await hostStand(spot)).parties).toEqual([]);
  });

  it("the owner page opens, and PINs, menu, tables, the room and 40 guests on one Wi-Fi are as before, at 25 hours and at 31 days", async () => {
    const spot = await r.open();
    const look = async () => {
      const { minimums, ...settings } = await ok<{ minimums: unknown }>(r.call("GET settings", spot.slug, { pin: spot.pins.owner }));
      const { layout } = await ok<{ layout: unknown }>(r.call("GET queue", spot.slug, { pin: spot.pins.host }));
      return { minimums, rest: { ...settings, layout } };
    };
    const owner = () => ok<{ sampleAllowed: boolean; insights: { lostRevenue: number } }>(r.call("GET insights", spot.slug, { pin: spot.pins.owner }));
    const before = await look();
    await fortyOnOneWifi(spot.slug);
    const { seated, held } = await busyRoom(spot);
    const gaveUp = await r.join(spot.slug, "Gave Up", 2);
    await ok(r.call("POST leave", spot.slug, { id: gaveUp.id }));
    expect((await owner()).insights.lostRevenue).toBeGreaterThan(0);

    for (const ahead of [25 * HOUR, 31 * DAY]) {
      jump(ahead);
      expect((await look()).rest).toEqual(before.rest);
      for (const [role, pin] of Object.entries(spot.pins)) {
        expect((await ok<{ role: string }>(r.call("GET session", spot.slug, { pin }))).role).toBe(role);
      }
      const { sampleAllowed, insights } = await owner();
      expect(sampleAllowed).toBe(false);
      // A day later last night still counts; a month later it's outside the week.
      if (ahead < DAY * 2) expect(insights.lostRevenue).toBeGreaterThan(0);
      else expect(insights.lostRevenue).toBe(0);
      await fortyOnOneWifi(spot.slug);
    }

    // The owner can't remove a table someone may still sit at, until the staff clear it.
    expect((await look()).minimums).not.toEqual(before.minimums);
    await everyTableComesFree(spot, [...seated, ...held]);
    expect((await look()).minimums).toEqual(before.minimums);
  });
});
