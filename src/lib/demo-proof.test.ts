// Phase 9: the live table demo must work every time. Judges of 3 and 7 join; the presenter
// frees Table 11 (8 seats) → the 7, then Table 5 (4 seats) → the 3. Pure rules first, then the
// real route handlers (in-memory store) for Notify and Reset.

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Party } from "./party";
import { DEMO_RESTAURANT } from "./restaurants";
import { SAMPLE_GUESTS } from "./sample-guests";
import {
  bestPartyFor,
  demoTableStates,
  partiesThatFit,
  tableSuggestions,
  tableViews,
  withPick,
  type TableStates,
} from "./tables";

const restaurant = DEMO_RESTAURANT;
const TABLES = restaurant.tables;
const NOW = new Date("2026-11-05T02:00:00Z").getTime();
const minutesAgo = (m: number) => new Date(NOW - m * 60000).toISOString();

function party(id: string, size: number, joinedMinutesAgo: number, overrides: Partial<Party> = {}): Party {
  return {
    id,
    restaurantSlug: "demo",
    name: id,
    size,
    status: "waiting",
    leftReason: null,
    joinedAt: minutesAgo(joinedMinutesAgo),
    notifiedAt: null,
    seatedAt: null,
    leftAt: null,
    quotedMinutes: 10,
    preorder: [],
    ...overrides,
  };
}

const free = { status: "available" as const, partyId: null, since: minutesAgo(0), heldFor: null, heldAt: null };
// The Reset floor with some tables freed by staff ("Guests left" → "Mark clean").
const floorWith = (...freeIds: string[]): TableStates => ({
  ...demoTableStates(TABLES, NOW),
  ...Object.fromEntries(freeIds.map((id) => [id, free])),
});
const suggest = (states: TableStates, parties: Party[], picks = {}) =>
  tableSuggestions(tableViews(TABLES, states, parties, NOW), parties, picks).map((s) => [s.table.id, s.party?.id ?? null]);

// Sample guests as they'd be in line: back-dated, so they joined before the judges.
const samples = SAMPLE_GUESTS.map((g, i) => party(`sample-${g.name}`, g.size, g.minutesAgo, { name: g.name, joinedAt: minutesAgo(20 + i) }));

describe("bestPartyFor (the rule behind every suggestion)", () => {
  const p = (id: string, size: number) => ({ id, size });
  it("8-top with {3, 7} → the 7", () => expect(bestPartyFor(8, [p("a", 3), p("b", 7)])?.id).toBe("b"));
  it("8-top with {3, 7, 8} → the 8", () => expect(bestPartyFor(8, [p("a", 3), p("b", 7), p("c", 8)])?.id).toBe("c"));
  it("4-top with {3, 7} → the 3", () => expect(bestPartyFor(4, [p("a", 3), p("b", 7)])?.id).toBe("a"));
  it("2-top with {3, 7} → nobody fits", () => expect(bestPartyFor(2, [p("a", 3), p("b", 7)])).toBeNull());
  it("a tie on empty seats goes to the earlier joiner", () => {
    expect(bestPartyFor(8, [p("first7", 7), p("second7", 7)])?.id).toBe("first7");
    expect(bestPartyFor(4, [p("first3", 3), p("second3", 3), p("two", 2)])?.id).toBe("first3");
  });
});

describe("the demo: free T11, then T5, with judges of 3 and 7", () => {
  const judgeA = party("judge-a", 3, 2);
  const judgeB = party("judge-b", 7, 1);

  function runDemo(line: Party[]) {
    // 1) Staff frees Table 11 → suggestion.
    const first = suggest(floorWith("T11"), line);
    // 2) Host notifies that party for Table 11 (it's now held for them).
    const winner = line.find((x) => x.id === first[0][1])!;
    const afterNotify = line.map((x) =>
      x.id === winner.id ? { ...x, status: "notified" as const, notifiedAt: minutesAgo(0), tableId: "T11" } : x,
    );
    const held = { ...floorWith("T11"), T11: { ...free, heldFor: winner.id, heldAt: minutesAgo(0) } };
    // 3) Staff frees Table 5 → suggestion.
    const second = suggest({ ...held, T5: free }, afterNotify);
    return { first, second };
  }

  it("T11 → the 7, then T5 → the 3", () => {
    const { first, second } = runDemo([judgeA, judgeB]);
    expect(first).toEqual([["T11", "judge-b"]]);
    expect(second).toEqual([["T5", "judge-a"]]);
  });

  it("same result when sample guests (2, 2, 5, 6) were added first", () => {
    expect(SAMPLE_GUESTS.map((g) => g.size)).toEqual([2, 2, 5, 6]);
    const { first, second } = runDemo([...samples, judgeA, judgeB]);
    expect(first).toEqual([["T11", "judge-b"]]);
    expect(second).toEqual([["T5", "judge-a"]]);
  });

  it("Reset leaves no table free, so no banner shows before the presenter starts", () => {
    expect(suggest(demoTableStates(TABLES, NOW), [...samples, judgeA, judgeB])).toEqual([]);
  });
});

describe("Pick someone else", () => {
  const judgeA = party("judge-a", 3, 3);
  const judgeB = party("judge-b", 7, 2);
  const judgeC = party("judge-c", 8, 1);
  const line = [judgeA, judgeB, judgeC];

  it("lists every waiting party that fits, best fit first, then line order", () => {
    const t11 = { seats: 8 };
    expect(partiesThatFit(t11, line).map((x) => x.id)).toEqual(["judge-c", "judge-b", "judge-a"]);
    const two3s = [party("x", 3, 5), party("y", 2, 4), party("z", 3, 3)];
    expect(partiesThatFit({ seats: 4 }, two3s).map((x) => x.id)).toEqual(["x", "z", "y"]);
    expect(partiesThatFit({ seats: 2 }, line)).toEqual([]);
  });

  it("the 8 wins T11 by default; picking the 7 replaces the suggestion for that table only", () => {
    expect(suggest(floorWith("T11"), line)).toEqual([["T11", "judge-c"]]);
    expect(suggest(floorWith("T11", "T5"), line, { T11: "judge-b" })).toEqual([
      ["T5", "judge-a"],
      ["T11", "judge-b"],
    ]);
  });

  it("a pick that doesn't fit (or isn't waiting) is ignored; the table keeps its best fit", () => {
    expect(suggest(floorWith("T5"), line, { T5: "judge-b" })).toEqual([["T5", "judge-a"]]);
    const notified = [judgeA, { ...judgeB, status: "notified" as const, tableId: "T9" }, judgeC];
    expect(suggest(floorWith("T11"), notified, { T11: "judge-b" })).toEqual([["T11", "judge-c"]]);
  });

  it("picking the same party for a second table moves them: the latest pick wins", () => {
    const picks = withPick(withPick({}, "T5", "judge-a"), "T11", "judge-a");
    expect(picks).toEqual({ T11: "judge-a" });
    expect(suggest(floorWith("T5", "T11"), line, picks)).toEqual([
      ["T5", null],
      ["T11", "judge-a"],
    ]);
  });

  it("a 'No one in line fits' table has nobody to pick", () => {
    expect(suggest(floorWith("T2"), line)).toEqual([["T2", null]]);
    expect(partiesThatFit({ seats: 2 }, line)).toEqual([]);
  });
});

// ---- Server: Notify for a table, and Reset ----

const OWNER = "359148";
type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
let store: typeof import("./store");
let notify: Handler;
let reset: Handler;

beforeAll(async () => {
  for (const name of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
    vi.stubEnv(name, "");
  }
  vi.stubEnv("HOST_PIN", "713206");
  vi.stubEnv("OWNER_PIN", OWNER);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  store = await import("./store");
  notify = (await import("@/app/api/r/[slug]/parties/[id]/notify/route")).POST as Handler;
  reset = (await import("@/app/api/r/[slug]/reset/route")).POST as Handler;
});

const post = (handler: Handler, path: string, params: Record<string, string>, body?: unknown) =>
  handler(
    new Request(`http://localhost/api/r/demo${path}`, {
      method: "POST",
      headers: { "x-host-pin": OWNER, "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    }),
    { params: Promise.resolve({ slug: "demo", ...params }) },
  );
const notifyFor = (partyId: string, tableId: string) => post(notify, `/parties/${partyId}/notify`, { id: partyId }, { tableId });
const tables = () => store.getTableStates(restaurant);

describe("Reset demo (server)", () => {
  it("leaves no table free: T6 and T10 cleaning, the rest occupied", async () => {
    expect((await post(reset, "/reset", {})).status).toBe(200);
    const floor = await tables();
    expect(Object.values(floor).filter((t) => t.status === "available")).toHaveLength(0);
    expect(Object.entries(floor).filter(([, t]) => t.status === "cleaning").map(([id]) => id).sort()).toEqual(["T10", "T6"]);
    expect(Object.values(floor).filter((t) => t.status === "occupied")).toHaveLength(9);
  });
});

describe("Notify for a table (server)", () => {
  let a: Party;
  let b: Party;

  beforeEach(async () => {
    // Everyone goes, also the parties the test before this one just added (Reset demo keeps those).
    await store.resetRestaurant("demo");
    await store.resetTables(restaurant);
    a = await store.createParty("demo", "Judge A", 3, 6);
    b = await store.createParty("demo", "Judge B", 7, 6);
    for (const id of ["T11", "T5"]) {
      await store.updateTable(restaurant, id, { kind: "guests-left" });
      await store.updateTable(restaurant, id, { kind: "clean" });
    }
  });

  it("notifies exactly the party clicked, even when another party is the 'best' fit", async () => {
    const response = await notifyFor(a.id, "T11"); // the 7 would be suggested; the host clicked the 3
    expect(response.status).toBe(200);
    expect((await store.getParty("demo", a.id))).toMatchObject({ status: "notified", tableId: "T11" });
    expect((await store.getParty("demo", b.id))?.status).toBe("waiting");
  });

  it("rejects a party that doesn't fit, with no change", async () => {
    const before = await tables();
    const response = await notifyFor(b.id, "T5");
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("Table 5 seats 4, too small for a party of 7.");
    expect((await store.getParty("demo", b.id))?.status).toBe("waiting");
    expect(await tables()).toEqual(before);
  });

  it("rejects a table just given to someone else (stale click), with no change", async () => {
    expect((await notifyFor(b.id, "T11")).status).toBe(200);
    const c = await store.createParty("demo", "Judge C", 8, 6);
    const before = await tables();
    const response = await notifyFor(c.id, "T11");
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("This table was just given to someone else. Pick again.");
    expect((await store.getParty("demo", c.id))?.status).toBe("waiting");
    expect(await tables()).toEqual(before);
  });

  it("rejects a table that's occupied or still being cleaned, with no change", async () => {
    const occupied = await notifyFor(a.id, "T7"); // 4 seats, occupied
    expect(occupied.status).toBe(409);
    expect((await occupied.json()).error).toBe("This table was just given to someone else. Pick again.");
    const cleaning = await notifyFor(a.id, "T6");
    expect(cleaning.status).toBe(409);
    expect((await cleaning.json()).error).toBe("Table 6 isn't free right now.");
    expect((await store.getParty("demo", a.id))?.status).toBe("waiting");
  });

  it("rejects an unknown table with a friendly 404", async () => {
    const response = await notifyFor(a.id, "T99");
    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("We couldn't find that table.");
  });
});
