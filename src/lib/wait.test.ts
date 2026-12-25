import { describe, expect, it } from "vitest";
import type { Party } from "./party";
import type { TableDef } from "./restaurants";
import { IN_LINE_MAX_MS, KEEP_PARTY_DAYS } from "./store";
import { demoTableStates, freeTableStates, type TableStates } from "./tables";
import { lineWithEstimates, quoteFor, waitInfo } from "./wait";

const NOW = new Date("2026-12-23T19:00:00Z").getTime();
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
const tables = (...seats: number[]): TableDef[] => seats.map((n, i) => ({ id: `T${i + 1}`, number: i + 1, seats: n }));

function party(id: string, overrides: Partial<Party> = {}): Party {
  return {
    id, restaurantSlug: "fern", name: id, size: 2, status: "waiting", leftReason: null, joinedAt: minutesAgo(5),
    notifiedAt: null, seatedAt: null, leftAt: null, quotedMinutes: null, preorder: [], ...overrides,
  };
}
const seat = (states: TableStates, id: string, partyId: string): TableStates => ({
  ...states,
  [id]: { ...states[id], status: "occupied", partyId },
});

describe("a free table", () => {
  const room = tables(2, 4);
  const free = freeTableStates(room, NOW);

  it("is said out loud instead of a guessed wait, only for a party that fits", () => {
    const info = waitInfo([], room, free, NOW);
    expect(quoteFor(info, 2)!.tableFree).toBe(true);
    expect(quoteFor(info, 4)!.tableFree).toBe(true);
    expect(quoteFor(info, 5)).toBeNull();
    expect(info.biggestTable).toBe(4);
  });

  it("goes to whoever is ahead first", () => {
    const line = [party("a", { joinedAt: minutesAgo(9) }), party("b", { joinedAt: minutesAgo(8) }), party("c")];
    const entries = lineWithEstimates(line, room, free, NOW);
    expect(entries.map((e) => Boolean(e.estimate!.tableFree))).toEqual([true, true, false]);
    expect(quoteFor(waitInfo(line, room, free, NOW), 2)!.tableFree).toBeUndefined();
  });

  it("held for a called party is neither free nor counted twice", () => {
    const called = party("a", { status: "notified", notifiedAt: minutesAgo(1), tableId: "T1" });
    const held = { ...free, T1: { ...free.T1, heldFor: "a", heldAt: minutesAgo(1) } };
    expect(waitInfo([called], room, held, NOW).spots.filter((s) => s.open).map((s) => s.seats)).toEqual([4]);
  });

  it("is not promised when the host seats people without the map", () => {
    const seated = party("a", { status: "seated", seatedAt: minutesAgo(2) });
    expect(waitInfo([seated], room, free, NOW).spots.some((s) => s.open)).toBe(false);
  });
});

// Guests' records are deleted 30 days after they joined, so "nobody was ever seated" and "nobody was seated
// lately" look the same. Only a table that changed lately shows the host uses the map.
describe("nobody seated on record", () => {
  const DAY = 24 * 60;
  const room = tables(2, 4);
  const floor = (minutesOld: number) => freeTableStates(room, NOW - minutesOld * 60_000);
  const promised = (states: TableStates, parties: Party[] = []) => quoteFor(waitInfo(parties, room, states, NOW), 2)!.tableFree === true;

  it("a new restaurant's free tables are still promised", () => {
    expect(promised(floor(0))).toBe(true);
    expect(promised(floor(7 * DAY))).toBe(true);
  });

  it("an old restaurant whose tables never changed gets a normal wait, on the join page and in line", () => {
    const old = floor(31 * DAY);
    expect(promised(old)).toBe(false);
    expect(quoteFor(waitInfo([], room, old, NOW), 2)!.low).toBeGreaterThan(1);
    expect(lineWithEstimates([party("a")], room, old, NOW)[0].estimate!.tableFree).toBeUndefined();
  });

  it("one table that changed lately is enough, whatever happened to it", () => {
    const old = floor(90 * DAY);
    expect(promised({ ...old, T2: { ...old.T2, since: minutesAgo(20 * DAY) } })).toBe(true);
    expect(promised({ ...old, T2: { ...old.T2, status: "cleaning", since: minutesAgo(20 * DAY) } })).toBe(true);
  });

  it("tables stop counting before the record of a guest who was in line when they changed is deleted", () => {
    // The last guest joins, a table is cleaned while they wait (12 hours at most), and they sit at the bar.
    const keep = KEEP_PARTY_DAYS * DAY;
    expect(promised(floor(keep))).toBe(false);
    expect(promised(floor(keep - IN_LINE_MAX_MS / 60_000))).toBe(false);
  });

  it("no table is promised when the saved floor is empty or its dates can't be read", () => {
    expect(promised({})).toBe(false);
    expect(promised({ T1: { ...floor(0).T1, since: "" }, T2: { ...floor(0).T2, since: "soon" } })).toBe(false);
  });

  it("an old restaurant's free tables are promised again once a party is seated at one", () => {
    const states = { ...floor(31 * DAY), T1: { ...floor(0).T1, status: "occupied" as const, partyId: "s", since: minutesAgo(3) } };
    const seated = party("s", { status: "seated", tableId: "T1", seatedAt: minutesAgo(3) });
    expect(promised(states, [seated])).toBe(true); // T2
    expect(promised(states, [{ ...seated, tableId: null }])).toBe(false);
  });
});

it("a party bigger than every table gets no time, and doesn't change anyone else's", () => {
  const room = tables(2, 6);
  const free = freeTableStates(room, NOW);
  const quotedRange = { low: 10, high: 15, at: minutesAgo(60) }; // told before the owner took out the big table
  const line = [party("big", { size: 8, joinedAt: minutesAgo(60), quotedRange }), party("two")];
  const [big, two] = lineWithEstimates(line, room, free, NOW);
  expect(big).toMatchObject({ position: 1, estimate: null, overBy: null });
  expect(two.estimate!.tableFree).toBe(true);
  expect(quoteFor(waitInfo(line, room, free, NOW), 6)).not.toBeNull();
});

it("a room filled in seconds quotes the eighth party a real wait, not one minute", () => {
  const room = tables(4, 4, 4, 4, 4, 4);
  let states = freeTableStates(room, NOW);
  const seated = room.map((t, i) => {
    states = seat(states, t.id, `s${i}`);
    return party(`s${i}`, { status: "seated", tableId: t.id, seatedAt: minutesAgo(1 - i / 30) });
  });
  const waiting = Array.from({ length: 8 }, (_, i) => party(`w${i}`, { joinedAt: minutesAgo(0.5 - i / 100) }));
  expect(quoteFor(waitInfo([...seated, ...waiting], room, states, NOW), 2)!.low).toBeGreaterThan(30);
});

describe("a full room", () => {
  const room = tables(2, 4);
  const full = (sat: number[]) => {
    let states = freeTableStates(room, NOW);
    const seated = room.map((t, i) => {
      states = seat(states, t.id, `s${i}`);
      states[t.id].since = minutesAgo(sat[i]);
      return party(`s${i}`, { status: "seated", tableId: t.id, joinedAt: minutesAgo(sat[i] + 1), seatedAt: minutesAgo(sat[i]) });
    });
    return { states, seated };
  };

  it("with nobody in line quotes until the first table that fits could be done, not two minutes", () => {
    const { states, seated } = full([4, 10]);
    const info = waitInfo(seated, room, states, NOW);
    expect(quoteFor(info, 2)!.low).toBeGreaterThanOrEqual(20);
    const { states: later, seated: sat } = full([25, 5]);
    expect(quoteFor(waitInfo(sat, room, later, NOW), 4)!.low).toBeGreaterThanOrEqual(25); // only T2 fits four
  });

  it("gives each party in line its own table to wait for", () => {
    const { states, seated } = full([10, 10]);
    const line = [party("a"), party("b", { joinedAt: minutesAgo(4) }), party("c", { joinedAt: minutesAgo(3) })];
    const lows = lineWithEstimates([...seated, ...line], room, states, NOW).map((e) => e.estimate!.low);
    expect(lows[0]).toBeGreaterThanOrEqual(20);
    expect(lows[2]).toBeGreaterThanOrEqual(50);
  });

  it("keeps the shortest meal after one party is seated at the bar", () => {
    const { states, seated } = full([4, 6]);
    const bar = party("bar", { status: "seated", seatedAt: minutesAgo(1) });
    expect(quoteFor(waitInfo([...seated, bar], room, states, NOW), 2)!.low).toBeGreaterThanOrEqual(24);
  });

  it("doesn't jump to hours because of a party forgotten on the list", () => {
    const { states, seated } = full([301, 302]);
    const forgotten = party("lost", { joinedAt: minutesAgo(300) });
    const walkIn = party("new", { status: "seated", tableId: "T2", joinedAt: minutesAgo(1), seatedAt: minutesAgo(0) });
    const info = waitInfo([...seated, forgotten, walkIn], room, seat(states, "T2", "new"), NOW);
    expect(info.turnIntervalMinutes).toBeLessThan(60);
  });

  it("still counts a called party whose table was removed", () => {
    const free = freeTableStates(tables(2), NOW);
    const called = party("a", { status: "notified", notifiedAt: minutesAgo(1), tableId: "T9" });
    expect(waitInfo([called], tables(2), free, NOW).spots.some((s) => s.open)).toBe(false);
  });
});

it("the demo's opening line is quoted exactly as in November", () => {
  const room = tables(2, 2, 2, 2, 4, 4, 4, 4, 6, 6, 8);
  const line = [party("early", { joinedAt: minutesAgo(17), restaurantSlug: "demo" }), party("late", { joinedAt: minutesAgo(5), restaurantSlug: "demo" })];
  const entries = lineWithEstimates(line, room, demoTableStates(room, NOW), NOW);
  expect(entries.map((e) => [e.id, e.position])).toEqual([["early", 1], ["late", 2]]);
  expect(entries[0].estimate).toEqual({ low: 5, high: 6, mid: 6 });
  // People left on the sample line for hours don't change it.
  const sat = [181, 1].map((m, i) =>
    party(`s${i}`, { restaurantSlug: "demo", status: "seated", tableId: `T${i + 1}`, joinedAt: minutesAgo(190), seatedAt: minutesAgo(m) }));
  const stale = party("stale", { restaurantSlug: "demo", joinedAt: minutesAgo(190) });
  const [head] = lineWithEstimates([...sat, stale], room, demoTableStates(room, NOW), NOW);
  expect(head.estimate).toEqual({ low: 5, high: 6, mid: 6 });
});
