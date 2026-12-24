// What a guest and the host see when the wait the guest was told turns out wrong. Real routes, moved clock.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { loadRoutes, type Spot } from "../../test-support/routes";
import type { WaitRange } from "./estimate";
import { GUEST_TEXT } from "./i18n/guest-text";
import type { Party } from "./party";

const EVENING = Date.parse("2026-12-24T18:00:00-08:00");
const later = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);
type Entry = Party & { position: number; estimate: WaitRange };
type Phone = { party: Party; position: number | null; estimate: WaitRange | null };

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
async function fullRoom() {
  const spot = await routes.open([{ seats: 4, count: 3 }]);
  for (const id of ["T1", "T2", "T3"]) {
    await host(spot, "seat", await routes.join(spot.slug, `At ${id}`), id);
    later(5);
  }
  return { spot, ana: await routes.join(spot.slug, "Ana") };
}
const show = (name: string, seen: unknown) => console.info(`SEEN ${name}: ${JSON.stringify(seen)}`);

it("1. still waiting past the high end", async () => {
  const { spot, ana } = await fullRoom();
  const first = await phone(spot, ana);
  later(first.estimate!.high + 10);
  const after = await phone(spot, ana);
  show("late guest", { first: told(first), after: told(after), position: after.position, answer: Object.keys(after), host: (await line(spot))[0] });
});

it("2. a table frees up much sooner", async () => {
  const { spot, ana } = await fullRoom();
  const first = await phone(spot, ana);
  later(4);
  await table(spot, "T1", "guests-left");
  const dirty = await phone(spot, ana);
  await table(spot, "T1", "clean");
  const free = await phone(spot, ana);
  await host(spot, "notify", ana, "T1");
  show("sooner", { first: told(first), dirty: told(dirty), free: told(free), called: (await phone(spot, ana)).party.status });
});

it("3. the host seats someone from behind", async () => {
  const { spot, ana } = await fullRoom();
  const bo = await routes.join(spot.slug, "Bo");
  const before = await phone(spot, ana);
  await table(spot, "T1", "guests-left");
  await table(spot, "T1", "clean");
  const free = await phone(spot, ana);
  await host(spot, "seat", bo, "T1");
  const after = await phone(spot, ana);
  show("passed over", { before: [before.position, told(before)], free: told(free), after: [after.position, told(after)], host: (await line(spot)).map((p) => [p.name, p.position]) });
});

it("4. too few seatings to know", async () => {
  const spot = await routes.open([{ seats: 4, count: 1 }]);
  // The host doesn't use the map, so no table can be promised, and only one party was ever seated.
  await host(spot, "seat", await routes.join(spot.slug, "First"));
  const ana = await routes.join(spot.slug, "Ana");
  const first = await phone(spot, ana);
  later(20);
  show("too few", { first: told(first), after: told(await phone(spot, ana)) });
});
