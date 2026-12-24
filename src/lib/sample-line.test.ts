import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/r/[slug]/sample-join/route";
import { POST as callMe } from "@/app/api/r/[slug]/parties/[id]/sample-call/route";
import { POST as openRestaurant } from "@/app/api/restaurants/route";
import { GET as hostStand } from "@/app/api/r/[slug]/queue/route";
import { POST as resetDemo } from "@/app/api/r/[slug]/reset/route";
import { POST as addSampleGuests } from "@/app/api/r/[slug]/sample-guests/route";
import { GET as phoneStatus } from "@/app/api/r/[slug]/parties/[id]/route";
import { DEMO_GUEST_MAX_AGE_MS, keepSampleTables, MAX_SAMPLE_JOINS, refreshSampleLine, SAMPLE_MAX_AGE_MS } from "./sample-line";
import { getRestaurant } from "./restaurant-store";
import { createParty, getParty, getTableStates, listParties, resetRestaurant, resetTables, savePushTarget, setPreorder, takePushTarget, updatePartyStatus, updateTable } from "./store";
import { tonightStats } from "./line";
import { tableViews } from "./tables";
import type { Party } from "./party";

// Lets one test step in just before a guest is put at a table.
const beforeSeat = vi.hoisted(() => ({ run: undefined as (() => Promise<void>) | undefined, tableId: undefined as string | undefined }));
vi.mock("./store", async (original) => {
  const store = await original<typeof import("./store")>();
  const updateTable: typeof store.updateTable = async (restaurant, tableId, change) => {
    if (change.kind === "seat" && beforeSeat.run) {
      beforeSeat.tableId = tableId;
      await beforeSeat.run();
    }
    return store.updateTable(restaurant, tableId, change);
  };
  return { ...store, updateTable };
});

let ip = 0;
const visitor = () => `10.8.0.${++ip}`;
async function join(slug = "demo", from = visitor(), body: unknown = {}) {
  const request = new Request(`http://localhost/api/r/${slug}/sample-join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": from },
    body: JSON.stringify(body),
  });
  const response = await POST(request, { params: Promise.resolve({ slug }) });
  return { status: response.status, body: (await response.json()) as { party: Party; error?: string } };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await resetRestaurant("demo");
  await resetTables((await getRestaurant("demo"))!);
  // Past the lock that stops two visitors from adding the sample guests twice.
  vi.setSystemTime(Date.now() + 60_000 * ++ip);
});
afterEach(() => vi.useRealTimers());

describe("POST /api/r/[slug]/sample-join", () => {
  it("adds three sample guests to an empty line and puts the visitor behind them", async () => {
    const { status, body } = await join();
    expect(status).toBe(201);
    const line = await listParties("demo");
    expect(line).toHaveLength(4);
    expect(line.every((p) => p.sample)).toBe(true);
    expect(body.party.status).toBe("waiting");
  });

  it("doesn't add sample guests when someone is already waiting", async () => {
    await createParty("demo", "Priya", 2, 5);
    await join();
    expect(await listParties("demo")).toHaveLength(2);
  });

  it("gives a visitor their own spot back", async () => {
    const from = visitor();
    const first = await join("demo", from);
    const again = await join("demo", from, { partyId: first.body.party.id });
    expect(again.status).toBe(200);
    expect(again.body.party.id).toBe(first.body.party.id);
  });

  it("clears old sample spots without counting them as walkaways, and never touches real guests", async () => {
    const real = await createParty("demo", "Priya", 2, 5);
    const old = await join();
    vi.setSystemTime(Date.now() + SAMPLE_MAX_AGE_MS + 1000);
    await join();
    expect(await getParty("demo", old.body.party.id)).toMatchObject({ status: "left", leftReason: "removed" });
    expect((await getParty("demo", real.id))?.status).toBe("waiting");
  });

  it("doesn't count a visitor who leaves the sample line as a walkaway", async () => {
    const { body } = await join();
    const real = await createParty("demo", "Priya", 2, 5);
    for (const id of [body.party.id, real.id]) await updatePartyStatus("demo", id, { status: "left", leftReason: "self" }, "waiting");
    expect(tonightStats(await listParties("demo"), Date.now(), 30, [])).toMatchObject({ walkaways: 1, lostRevenue: 60 });
  });

  it("refuses any restaurant that isn't the demo", async () => {
    const opened = await openRestaurant(
      new Request("http://localhost/api/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": visitor() },
        body: JSON.stringify({
          name: `Birch Table ${Date.now()}`,
          avgCheckPerPerson: 30,
          timeZone: "America/New_York",
          tables: [{ seats: 2, count: 1 }],
          menu: [],
        }),
      }),
    );
    const { slug } = (await opened.json()) as { slug: string };
    expect((await join(slug)).status).toBe(403);
    expect(await listParties(slug)).toEqual([]);
  });

  it("stops one visitor from filling the line", async () => {
    const from = visitor();
    for (let i = 0; i < MAX_SAMPLE_JOINS; i++) expect((await join("demo", from)).status).toBe(201);
    const refused = await join("demo", from);
    expect(refused.status).toBe(429);
    expect(refused.body.error).toMatch(/try again/i);
  });
});

async function call(id: string, slug = "demo") {
  const response = await callMe(new Request("http://localhost/", { method: "POST" }), { params: Promise.resolve({ slug, id }) });
  return { status: response.status, body: (await response.json()) as { party: Party; error?: string } };
}

describe("POST /api/r/[slug]/parties/[id]/sample-call", () => {
  it("calls a one-tap visitor to a table that fits and holds it for them", async () => {
    const demo = (await getRestaurant("demo"))!;
    const { party } = (await join()).body;
    const { status, body } = await call(party.id);
    expect(status).toBe(200);
    expect(body.party).toMatchObject({ id: party.id, status: "notified" });
    const views = tableViews(demo.tables, await getTableStates(demo), await listParties("demo"), Date.now());
    const table = views.find((t) => t.id === body.party.tableId)!;
    expect(table.reservedFor?.partyId).toBe(party.id);
    expect(table.seats).toBeGreaterThanOrEqual(party.size);
  });

  it("sends their order to the kitchen, like the host's Notify", async () => {
    const demo = (await getRestaurant("demo"))!;
    const { party } = (await join()).body;
    await setPreorder("demo", party.id, [{ itemId: demo.menu[0].id, qty: 1 }]);
    expect((await call(party.id)).body.party.foodReadyAt).toBeTruthy();
  });

  it("answers a double tap with the same table and holds only one", async () => {
    const demo = (await getRestaurant("demo"))!;
    const { party } = (await join()).body;
    const [a, b] = await Promise.all([call(party.id), call(party.id)]);
    const again = await call(party.id);
    expect([a.status, b.status, again.status]).toEqual([200, 200, 200]);
    const { tableId } = (await getParty("demo", party.id))!;
    expect([a, b, again].map((r) => r.body.party.tableId)).toEqual([tableId, tableId, tableId]);
    const held = Object.entries(await getTableStates(demo)).filter(([, t]) => t.heldFor === party.id);
    expect(held.map(([id]) => id)).toEqual([tableId]);
  });

  it("never promises one table to two visitors", async () => {
    const visitors = [];
    for (let i = 0; i < 4; i++) visitors.push((await join()).body.party.id);
    const calls = await Promise.all(visitors.map((id) => call(id)));
    const tables = calls.filter((c) => c.status === 200).map((c) => c.body.party.tableId);
    expect(tables.length).toBeGreaterThanOrEqual(2);
    expect(new Set(tables).size).toBe(tables.length);
  });

  it("keeps finding tables for a long run of visitors", async () => {
    for (let i = 0; i < 16; i++) {
      const { party } = (await join()).body;
      expect((await call(party.id)).status, `visitor ${i + 1}`).toBe(200);
      vi.setSystemTime(Date.now() + 4 * 60_000);
    }
  });

  it("says so in words when every table is promised to someone", async () => {
    const statuses = [];
    let refused: string | undefined;
    for (let i = 0; i < 20 && !refused; i++) {
      const result = await call((await join()).body.party.id);
      statuses.push(result.status);
      refused = result.body.error;
    }
    expect(statuses.at(-1)).toBe(409);
    expect(refused).toMatch(/taken right now/);
  });

  it("frees the table of whoever was called longest ago once every table is promised", async () => {
    const ids: string[] = [];
    let last: Awaited<ReturnType<typeof call>>;
    do {
      ids.push((await join()).body.party.id);
      last = await call(ids.at(-1)!);
    } while (last.status === 200);
    const first = (await getParty("demo", ids[0]))!;
    vi.setSystemTime(Date.now() + 61_000);
    const again = await call(ids.at(-1)!);
    expect(again.status).toBe(200);
    // The first visitor's page ends as "seated", never as "you left the line".
    expect(await getParty("demo", ids[0])).toMatchObject({ status: "seated" });
    expect(again.body.party.tableId).toBe(first.tableId);
    expect((await getParty("demo", ids[1]))?.status).toBe("notified");
  });

  it("keeps a new visitor near the front, however many tried it before", async () => {
    const places: number[] = [];
    for (let i = 0; i < 40; i++) {
      const { party } = (await join()).body;
      const line = (await listParties("demo")).filter((p) => p.status === "waiting" || p.status === "notified");
      places.push(line.length);
      expect((await call(party.id)).status, `visitor ${i + 1}`).toBe(200);
      vi.setSystemTime(Date.now() + 90_000);
    }
    expect(Math.max(...places)).toBeLessThanOrEqual(10);
  });

  it("never drops a visitor who is still waiting to make room", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 9; i++) ids.push((await join()).body.party.id);
    vi.setSystemTime(Date.now() + 12 * 60_000);
    await join();
    for (const id of ids) expect((await getParty("demo", id))?.status).toBe("waiting");
  });

  it("refuses made-up guests, people who typed a name, people who left, and unknown spots", async () => {
    const visitor = (await join()).body.party;
    const madeUp = await createParty("demo", "Clem", 2, 5, Date.now(), false, true, true);
    const typed = await createParty("demo", "Priya", 2, 5);
    expect((await call(madeUp.id)).status).toBe(403);
    expect((await call(typed.id)).status).toBe(403);
    expect((await getParty("demo", typed.id))?.status).toBe("waiting");
    await updatePartyStatus("demo", visitor.id, { status: "left", leftReason: "self" }, "waiting");
    expect((await call(visitor.id)).status).toBe(409);
    expect((await call("nope")).status).toBe(404);
  });

  it("refuses any restaurant that isn't the demo", async () => {
    const opened = await openRestaurant(
      new Request("http://localhost/api/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": visitor() },
        body: JSON.stringify({
          name: `Cedar Table ${Date.now()}`, avgCheckPerPerson: 30, timeZone: "America/New_York",
          tables: [{ seats: 2, count: 1 }], menu: [],
        }),
      }),
    );
    const { slug } = (await opened.json()) as { slug: string };
    const guest = await createParty(slug, "Priya", 2, 5, Date.now(), false, true);
    expect((await call(guest.id, slug)).status).toBe(403);
    expect((await getParty(slug, guest.id))?.status).toBe("waiting");
  });
});

describe("the sample floor", () => {
  it("gets tables back from visitors who called themselves and never sat down", async () => {
    const demo = (await getRestaurant("demo"))!;
    for (let i = 0; i < 16; i++) {
      const { body } = await join();
      const states = await getTableStates(demo);
      const views = tableViews(demo.tables, states, await listParties("demo"), Date.now());
      const table = views.find((t) => !t.reservedFor && t.status !== "occupied");
      expect(table, `visitor ${i + 1}`).toBeDefined();
      if (table!.status === "cleaning") await updateTable(demo, table!.id, { kind: "clean" });
      const id = body.party.id;
      const hold = { kind: "hold", partyId: id, notifiedHere: new Set<string>(), waiting: new Set([id]) } as const;
      expect((await updateTable(demo, table!.id, hold)).ok).toBe(true);
      await updatePartyStatus("demo", id, { status: "notified", tableId: table!.id });
      vi.setSystemTime(Date.now() + 4 * 60_000);
    }
  });

  it("never runs out of tables, however many visitors seat themselves", async () => {
    const demo = (await getRestaurant("demo"))!;
    for (let i = 0; i < 14; i++) {
      const { body } = await join();
      const states = await getTableStates(demo);
      const table = demo.tables.find((t) => states[t.id].status === "cleaning" && t.seats >= 2);
      expect(table, `visitor ${i + 1}`).toBeDefined();
      expect((await updateTable(demo, table!.id, { kind: "clean" })).ok).toBe(true);
      const party = body.party.id;
      const waiting = new Set([party]);
      expect((await updateTable(demo, table!.id, { kind: "seat", partyId: party, notifiedHere: new Set(), waiting })).ok).toBe(true);
      await updatePartyStatus("demo", party, { status: "seated", tableId: table!.id });
      vi.setSystemTime(Date.now() + 60_000);
    }
  });
});

describe("the sample line keeps itself fresh", () => {
  const MIN = 60_000;
  const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MIN);
  type Stand = { parties: Party[]; stats: { avgWaitMinutes: number | null; walkaways: number } };
  async function open(slug = "demo", pin = process.env.OWNER_PIN!): Promise<Stand> {
    const request = new Request(`http://localhost/api/r/${slug}/queue`, { headers: { "x-host-pin": pin, "x-forwarded-for": visitor() } });
    const response = await hostStand(request, { params: Promise.resolve({ slug }) });
    expect(response.status).toBe(200);
    return (await response.json()) as Stand;
  }
  const longest = (parties: Party[]) => Math.max(...parties.map((p) => (Date.now() - new Date(p.joinedAt).getTime()) / MIN));

  // Each test gets its own day, so no lock or quiet time from an earlier one is still running.
  let day = 0;
  beforeEach(() => {
    vi.stubEnv("OWNER_PIN", "359148");
    wait(++day * 24 * 60);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("shows a believable line after hours with nobody looking", async () => {
    await join();
    wait(91);
    const { parties, stats } = await open();
    expect(parties.map((p) => p.name)).toEqual(["Sandy", "Finn", "Coral"]);
    expect(parties.every((p) => p.sample)).toBe(true);
    expect(longest(parties)).toBeLessThan(20);
    expect(stats).toMatchObject({ avgWaitMinutes: 14, walkaways: 0 });
  });

  it("moves along while someone watches: never a long wait, never an empty line, never a pile of records", async () => {
    for (let i = 0; i < 6 * 60; i++) {
      const { parties, stats } = await open();
      expect(parties.length, `minute ${i}`).toBeGreaterThan(0);
      expect(new Set(parties.map((p) => p.name)).size).toBe(parties.length);
      expect(longest(parties)).toBeLessThanOrEqual(25);
      expect(stats.avgWaitMinutes).toBeGreaterThanOrEqual(10);
      expect(stats.avgWaitMinutes).toBeLessThanOrEqual(25);
      wait(1);
    }
    expect((await listParties("demo")).length).toBeLessThan(60);
  });

  it("never sits a made-up guest at a table a visitor is called to in the same moment", async () => {
    const { id } = (await join()).body.party;
    wait(13);
    // The visitor taps right after a table is cleaned for Sandy, and before she sits down.
    let tapped: Awaited<ReturnType<typeof call>> | undefined;
    beforeSeat.run = async () => {
      beforeSeat.run = undefined;
      const demo = (await getRestaurant("demo"))!;
      for (const [tableId, t] of Object.entries(await getTableStates(demo))) {
        // Leave the visitor only that table.
        if (t.status === "available" && tableId !== beforeSeat.tableId) {
          const other = await createParty("demo", `Guest ${tableId}`, 2, 5);
          await updateTable(demo, tableId, { kind: "hold", partyId: other.id, notifiedHere: new Set(), waiting: new Set([other.id]) });
        }
      }
      tapped = await call(id);
    };
    await open();
    expect(tapped?.body.party).toMatchObject({ status: "notified", tableId: beforeSeat.tableId });
    const demo = (await getRestaurant("demo"))!;
    expect((await getTableStates(demo))[beforeSeat.tableId!]).toMatchObject({ status: "available", heldFor: id });
  });

  it("never takes the table of a visitor the host just seated", async () => {
    const demo = (await getRestaurant("demo"))!;
    const { body } = await join();
    const smallest = demo.tables.filter((t) => t.seats === 2);
    const states = await getTableStates(demo);
    for (const t of smallest) {
      if (states[t.id].status === "occupied") await updateTable(demo, t.id, { kind: "guests-left" });
      await updateTable(demo, t.id, { kind: "clean" });
    }
    const id = body.party.id;
    const table = smallest[0].id;
    expect((await updateTable(demo, table, { kind: "seat", partyId: id, notifiedHere: new Set(), waiting: new Set([id]) })).ok).toBe(true);
    await updatePartyStatus("demo", id, { status: "seated", tableId: table });
    wait(11);
    const { parties } = await open();
    expect(parties.map((p) => p.name)).not.toContain("Sandy");
    expect((await getTableStates(demo))[table]).toMatchObject({ status: "occupied", partyId: id });
  });

  // Seats a guest at a table the way the host stand does, and says which one.
  async function seat(id: string, tableId: string) {
    const demo = (await getRestaurant("demo"))!;
    if ((await getTableStates(demo))[tableId].status === "occupied") await updateTable(demo, tableId, { kind: "guests-left" });
    await updateTable(demo, tableId, { kind: "clean" });
    expect((await updateTable(demo, tableId, { kind: "seat", partyId: id, notifiedHere: new Set(), waiting: new Set([id]) })).ok).toBe(true);
    await updatePartyStatus("demo", id, { status: "seated", tableId });
  }

  it.each([[11, true], [85, true], [95, false]])("filling the empty line again %i minutes later: visitor keeps their table = %s", async (minutes, keeps) => {
    const guest = await createParty("demo", "Priya", 2, 5);
    await seat(guest.id, "T11");
    wait(minutes);
    expect((await open()).parties.map((p) => p.name)).toEqual(["Sandy", "Finn", "Coral"]);
    const { T11 } = await getTableStates((await getRestaurant("demo"))!);
    if (keeps) expect(T11).toMatchObject({ status: "occupied", partyId: guest.id });
    else expect(T11.partyId).not.toBe(guest.id);
  });

  it("clears made-up guests' tables before a visitor's, even when the visitor sat down first", async () => {
    const demo = (await getRestaurant("demo"))!;
    const guest = await createParty("demo", "Ray", 2, 5); // typed by a person, though the sample line uses it too
    await seat(guest.id, "T11");
    wait(1);
    // Every other table is taken after the visitor's, so theirs is the oldest.
    for (const t of demo.tables.filter((t) => t.id !== "T11")) {
      const other = await createParty("demo", "Sandy", 2, 5, Date.now(), false, true, true);
      await seat(other.id, t.id);
    }
    wait(1);
    await keepSampleTables(demo);
    const states = await getTableStates(demo);
    expect(states.T11).toMatchObject({ status: "occupied", partyId: guest.id });
    expect(Object.values(states).filter((t) => t.status === "cleaning")).toHaveLength(2);
  });

  it("two host stands opened at once don't fill the line twice", async () => {
    await Promise.all([open(), open(), open()]);
    expect((await open()).parties).toHaveLength(3);
  });

  it("keeps a table seated by a made-up guest on the map", async () => {
    await open();
    const seated = (await listParties("demo")).find((p) => p.status === "seated")!;
    const states = await getTableStates((await getRestaurant("demo"))!);
    expect(states[seated.tableId!]).toMatchObject({ status: "occupied", partyId: seated.id });
  });

  it("leaves someone who typed their own name alone for an hour and a half", async () => {
    const guest = await createParty("demo", "Priya", 2, 5);
    vi.setSystemTime(Date.now() + DEMO_GUEST_MAX_AGE_MS - MIN);
    expect((await open()).parties.map((p) => p.name)).toEqual(["Priya"]);
    wait(2);
    expect((await open()).parties.map((p) => p.name)).toEqual(["Sandy", "Finn", "Coral"]);
    expect(await getParty("demo", guest.id)).toMatchObject({ status: "left", leftReason: "removed" });
  });

  const reset = () =>
    resetDemo(
      new Request("http://localhost/api/r/demo/reset", { method: "POST", headers: { "x-host-pin": "359148", "x-forwarded-for": visitor() } }),
      { params: Promise.resolve({ slug: "demo" }) },
    );

  const sampleGuests = () =>
    addSampleGuests(
      new Request("http://localhost/api/r/demo/sample-guests", { method: "POST", headers: { "x-host-pin": "359148", "x-forwarded-for": visitor() } }),
      { params: Promise.resolve({ slug: "demo" }) },
    );

  it("stays empty for 30 minutes after the latest Reset demo, so a presenter starts from nothing", async () => {
    expect((await reset()).status).toBe(200);
    wait(28);
    expect((await open()).parties).toEqual([]);
    expect((await reset()).status).toBe(200);
    wait(28);
    expect((await open()).parties).toEqual([]);
    wait(3);
    expect((await open()).parties).toHaveLength(3);
  });

  it("Reset demo keeps anyone who joined in the last 10 minutes, with their table and their alert, and clears everyone else", async () => {
    const demo = (await getRestaurant("demo"))!;
    const early = await createParty("demo", "Early", 2, 5);
    const earlyTap = (await join()).body.party;
    const target = { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "k", auth: "a" }, language: "en" } as const;
    expect(await savePushTarget("demo", early.id, target)).toBe("saved");
    wait(10.1);
    const waiting = await createParty("demo", "Waiting", 2, 5);
    const called = await createParty("demo", "Called", 2, 5);
    const seated = await createParty("demo", "Sat Down", 2, 5);
    const gone = await createParty("demo", "Gone", 2, 5);
    const tapped = (await join()).body.party;
    for (const p of [waiting, called]) expect(await savePushTarget("demo", p.id, target)).toBe("saved");
    for (const id of ["T1", "T2", "T3", "T4"]) {
      await updateTable(demo, id, { kind: "guests-left" });
      expect((await updateTable(demo, id, { kind: "clean" })).ok).toBe(true);
    }
    const none = new Set<string>();
    const claim = (kind: "hold" | "seat", p: Party, id: string) =>
      updateTable(demo, id, { kind, partyId: p.id, notifiedHere: none, waiting: new Set([p.id]) });
    expect((await claim("hold", called, "T1")).ok).toBe(true);
    await updatePartyStatus("demo", called.id, { status: "notified", tableId: "T1" });
    expect((await claim("seat", seated, "T2")).ok).toBe(true);
    await updatePartyStatus("demo", seated.id, { status: "seated", tableId: "T2" });
    expect((await claim("hold", gone, "T3")).ok).toBe(true);
    await updatePartyStatus("demo", gone.id, { status: "left", leftReason: "self" });

    expect((await reset()).status).toBe(200);
    for (const p of [early, earlyTap]) expect(await getParty("demo", p.id)).toBeNull();
    expect((await open()).parties.map((p) => p.id).sort()).toEqual([waiting.id, called.id, tapped.id].sort());
    expect(await getParty("demo", seated.id)).toMatchObject({ status: "seated", tableId: "T2" });
    const floor = await getTableStates(demo);
    expect(floor.T1).toMatchObject({ status: "available", heldFor: called.id });
    expect(floor.T2).toMatchObject({ status: "occupied", partyId: seated.id });
    // Nobody who stayed has these, so they are back to the starting floor.
    for (const id of ["T3", "T4"]) expect(floor[id]).toMatchObject({ status: "occupied", partyId: null, heldFor: null });
    expect(await takePushTarget(waiting.id)).toMatchObject(target);
    expect(await takePushTarget(early.id)).toBeNull();
  });

  it("Reset demo clears made-up guests at once, but not a person who has the same name", async () => {
    await open(); // the sample line fills itself
    expect((await sampleGuests()).status).toBe(201);
    const sandy = await createParty("demo", "Sandy", 2, 5);
    expect((await listParties("demo")).length).toBeGreaterThan(7);
    expect((await reset()).status).toBe(200);
    expect((await listParties("demo")).map((p) => p.id)).toEqual([sandy.id]);
  });

  it("doesn't undo a table someone just cleared", async () => {
    const demo = (await getRestaurant("demo"))!;
    wait(60);
    const taken = Object.entries(await getTableStates(demo)).find(([, t]) => t.status === "occupied")![0];
    expect((await updateTable(demo, taken, { kind: "guests-left" })).ok).toBe(true);
    expect((await open()).parties).toEqual([]);
    expect((await getTableStates(demo))[taken].status).toBe("cleaning");
    wait(6);
    expect((await open()).parties).toHaveLength(3);
  });

  it("moves along for a visitor who only has their phone open", async () => {
    const { body } = await join();
    const phone = async () => {
      const response = await phoneStatus(new Request(`http://localhost/api/r/demo/parties/${body.party.id}`), {
        params: Promise.resolve({ slug: "demo", id: body.party.id }),
      });
      return ((await response.json()) as { position: number | null }).position;
    };
    expect(await phone()).toBe(4);
    wait(11);
    expect(await phone()).toBe(3);
    wait(4);
    expect(await phone()).toBe(2);
  });

  it("still answers when the refresh fails", async () => {
    const demo = (await getRestaurant("demo"))!;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const old = await createParty("demo", "Priya", 2, 5, Date.now() - 100 * MIN);
    // A room with no tables list makes the refresh throw.
    expect(await refreshSampleLine({ ...demo, tables: undefined as never }, [old])).toBe(false);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("never touches a real restaurant's line, even one with the same names in it", async () => {
    const opened = await openRestaurant(
      new Request("http://localhost/api/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": visitor() },
        body: JSON.stringify({ name: `Alder Room ${Date.now()}`, avgCheckPerPerson: 30, timeZone: "America/New_York", tables: [{ seats: 2, count: 1 }], menu: [] }),
      }),
    );
    const { slug, pins } = (await opened.json()) as { slug: string; pins: { owner: string } };
    expect((await open(slug, pins.owner)).parties).toEqual([]);
    await createParty(slug, "Sandy", 2, 5, Date.now(), false, true);
    const before = JSON.stringify([await listParties(slug), await getTableStates((await getRestaurant(slug))!)]);
    wait(180);
    expect((await open(slug, pins.owner)).parties.map((p) => p.name)).toEqual(["Sandy"]);
    expect(JSON.stringify([await listParties(slug), await getTableStates((await getRestaurant(slug))!)])).toBe(before);
  });
});
