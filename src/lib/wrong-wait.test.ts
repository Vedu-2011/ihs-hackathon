// What a guest and the host see when the wait the guest was told turns out wrong. Real routes, moved clock.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { loadRoutes, type Spot } from "../../test-support/routes";
import type { WaitRange } from "./estimate";
import { GUEST_TEXT } from "./i18n/guest-text";
import type { Party } from "./party";

const EVENING = Date.parse("2026-12-24T18:00:00-08:00");
const later = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);
type Entry = Party & { position: number; estimate: WaitRange | null; overBy: number | null };
type Phone = { party: Party; position: number | null; estimate: WaitRange | null; overBy: number | null; biggestTable: number | null };

let routes: Awaited<ReturnType<typeof loadRoutes>>;
beforeAll(async () => {
  routes = await loadRoutes();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: EVENING });
});
afterEach(() => {
  vi.useRealTimers();
});

const phone = async (spot: Spot, party: Party): Promise<Phone> => (await routes.call("GET party", spot.slug, { id: party.id })).json();
const line = async (spot: Spot): Promise<Entry[]> => (await (await routes.call("GET queue", spot.slug, { pin: spot.pins.host })).json()).parties;
const told = (seen: Phone) => (seen.estimate ? GUEST_TEXT.en.waitRange(seen.estimate) : null);
async function host(spot: Spot, route: "seat" | "notify", party: Party, tableId?: string) {
  const answer = await routes.call(`POST ${route}`, spot.slug, { pin: spot.pins.host, id: party.id, body: tableId ? { tableId } : {} });
  expect(answer.status).toBe(200);
}
async function table(spot: Spot, tableId: string, action: string) {
  expect((await routes.call("POST table", spot.slug, { pin: spot.pins.staff, tableId, body: { action } })).status).toBe(200);
}
// Three tables for 4, filled five minutes apart, so there are real seatings to go on. Then Ana joins.
async function fullRoom(tables = [{ seats: 4, count: 3 }]) {
  const spot = await routes.open(tables);
  for (const id of ["T1", "T2", "T3"]) {
    await host(spot, "seat", await routes.join(spot.slug, `At ${id}`), id);
    later(5);
  }
  return { spot, ana: await routes.join(spot.slug, "Ana") };
}

it("a guest past the top of their range is marked late, on their phone and for the host", async () => {
  const { spot, ana } = await fullRoom();
  const first = await phone(spot, ana);
  expect(told(first)).toBe("about 15–20 min");
  expect(first.overBy).toBeNull();
  later(20);
  expect((await phone(spot, ana)).overBy).toBeNull(); // the top itself is still inside
  later(10);
  const late = await phone(spot, ana);
  expect(late.overBy).toBe(10);
  expect(late.party.quotedRange).toMatchObject({ low: 15, high: 20 });
  expect((await line(spot)).map((p) => [p.name, p.position, p.overBy])).toEqual([["Ana", 1, 10]]);
});

it("being late never moves or drops anyone, and only the late one is marked", async () => {
  const { spot, ana } = await fullRoom();
  later(15);
  await routes.join(spot.slug, "Bo");
  const before = (await line(spot)).map((p) => p.id);
  later(8);
  const after = await line(spot);
  expect(after.map((p) => p.id)).toEqual(before);
  expect(after.map((p) => [p.name, p.overBy])).toEqual([["Ana", 3], ["Bo", null]]);
  expect((await phone(spot, ana)).position).toBe(1);
});

it("a sooner table is not late: the wait drops, then the guest is called", async () => {
  const { spot, ana } = await fullRoom();
  later(4);
  await table(spot, "T1", "guests-left");
  expect(told(await phone(spot, ana))).toBe("about 8–10 min");
  await table(spot, "T1", "clean");
  expect(told(await phone(spot, ana))).toBe("A table is free now");
  await host(spot, "notify", ana, "T1");
  later(60);
  const called = await phone(spot, ana);
  expect([called.party.status, called.overBy]).toEqual(["notified", null]); // called: no longer waiting for a table
});

// Already true before this change. Here so it stays true.
it("a guest passed over keeps their place", async () => {
  const { spot, ana } = await fullRoom();
  const bo = await routes.join(spot.slug, "Bo");
  await table(spot, "T1", "guests-left");
  await table(spot, "T1", "clean");
  await host(spot, "seat", bo, "T1");
  expect((await phone(spot, ana)).position).toBe(1);
  expect((await line(spot)).map((p) => [p.name, p.position])).toEqual([["Ana", 1]]);
});

it("told a table is free, and still waiting after 5 minutes: late", async () => {
  const spot = await routes.open([{ seats: 4, count: 3 }]);
  const ana = await routes.join(spot.slug, "Ana");
  expect(told(await phone(spot, ana))).toBe("A table is free now");
  later(5);
  expect((await phone(spot, ana)).overBy).toBeNull();
  later(2);
  expect((await phone(spot, ana)).overBy).toBe(2);
});

it("a walk-in is marked for the host too", async () => {
  const { spot } = await fullRoom();
  expect((await routes.call("POST walk-ins", spot.slug, { pin: spot.pins.host, body: { name: "Bo", size: 2 } })).status).toBe(201);
  later(120);
  const bo = (await line(spot)).find((p) => p.name === "Bo")!;
  expect(bo.overBy).toBe(120 - bo.quotedRange!.high);
});

it("a party no table fits gets no time on the phone or for the host, and is never called late", async () => {
  const { spot } = await fullRoom();
  const tryId = "c".repeat(32);
  const ask = async (size: number): Promise<Party> => (await (await routes.call("POST join", spot.slug, { body: { name: "Cy", size, tryId } })).json()).party;
  await ask(2);
  const big = await ask(6); // the same guest, asking again for six: the range for two must go
  expect(big).toMatchObject({ size: 6, quotedMinutes: null });
  expect(big.quotedRange).toBeUndefined();
  expect(await phone(spot, big)).toMatchObject({ estimate: null, overBy: null, biggestTable: 4 });
  later(120);
  expect(await phone(spot, big)).toMatchObject({ estimate: null, overBy: null, biggestTable: 4 });
  expect((await line(spot)).find((p) => p.id === big.id)).toMatchObject({ estimate: null, overBy: null });
  const walkIn = await routes.call("POST walk-ins", spot.slug, { pin: spot.pins.host, body: { name: "Di", size: 8 } });
  expect(walkIn.status).toBe(201);
  expect((await walkIn.json()).party.quotedMinutes).toBeNull();
});

it("a party that fits is not told about the biggest table", async () => {
  const { spot, ana } = await fullRoom();
  expect((await phone(spot, ana)).biggestTable).toBeNull();
});

it("asking again with another party size keeps the range for the new size", async () => {
  const { spot } = await fullRoom([{ seats: 4, count: 2 }, { seats: 6, count: 1 }]);
  const tryId = "a".repeat(32);
  const ask = async (size: number): Promise<Party> => (await (await routes.call("POST join", spot.slug, { body: { name: "Cy", size, tryId } })).json()).party;
  const [two, six] = [await ask(2), await ask(6)]; // only the last table seats six, so the range differs
  expect(six.id).toBe(two.id);
  expect(six.quotedRange).not.toEqual(two.quotedRange);
  expect(six.quotedMinutes).toBe(Math.round((six.quotedRange!.low + six.quotedRange!.high) / 2));
});

it("told a new range on a later try, a guest is late by that one, not by the first minute they joined", async () => {
  const { spot } = await fullRoom();
  const tryId = "b".repeat(32);
  const ask = async (size: number): Promise<Party> => (await (await routes.call("POST join", spot.slug, { body: { name: "Cy", size, tryId } })).json()).party;
  await ask(2);
  later(12);
  const again = await ask(4);
  const top = again.quotedRange!.high;
  later(top);
  expect((await phone(spot, again)).overBy).toBeNull();
  later(3);
  expect((await phone(spot, again)).overBy).toBe(3);
});

it("a party saved before the range was kept is never called late", async () => {
  const { spot } = await fullRoom();
  const { createParty } = await import("./store");
  const old = await createParty(spot.slug, "Old", 2, 6);
  later(90);
  expect((await phone(spot, old)).overBy).toBeNull();
});
