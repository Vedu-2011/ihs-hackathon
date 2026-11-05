import { describe, expect, it } from "vitest";
import type { Party } from "./party";
import { getRestaurant } from "./restaurants";
import {
  bestPartyFor,
  changeTable,
  demoTableStates,
  tableOptionsFor,
  tableSuggestions,
  tableViews,
  type TableState,
} from "./tables";

const NOW = new Date("2026-11-05T02:00:00Z").getTime();
const ISO = new Date(NOW).toISOString();
const minutesAgo = (m: number) => new Date(NOW - m * 60000).toISOString();
const TABLES = getRestaurant("demo")!.tables;

function party(id: string, size: number, overrides: Partial<Party> = {}): Party {
  return {
    id,
    restaurantSlug: "demo",
    name: id,
    size,
    status: "waiting",
    leftReason: null,
    joinedAt: minutesAgo(30),
    notifiedAt: null,
    seatedAt: null,
    leftAt: null,
    quotedMinutes: 10,
    preorder: [],
    ...overrides,
  };
}

describe("White Crab floor", () => {
  it("has T1–T4 for 2, T5–T8 for 4, T9–T10 for 6 and T11 for 8", () => {
    expect(TABLES.map((t) => `${t.id}:${t.seats}`)).toEqual([
      "T1:2", "T2:2", "T3:2", "T4:2", "T5:4", "T6:4", "T7:4", "T8:4", "T9:6", "T10:6", "T11:8",
    ]);
  });

  it("resets to a floor with no free table: T6 and T10 cleaning, the rest occupied", () => {
    const states = demoTableStates(TABLES, NOW);
    expect(Object.values(states).filter((t) => t.status === "available")).toHaveLength(0);
    expect(Object.entries(states).filter(([, t]) => t.status === "cleaning").map(([id]) => id)).toEqual(["T6", "T10"]);
    expect(Object.values(states).filter((t) => t.status === "occupied")).toHaveLength(9);
  });
});

describe("table transitions", () => {
  const occupied: TableState = { status: "occupied", partyId: "p1", since: minutesAgo(40) };
  const cleaning: TableState = { status: "cleaning", partyId: null, since: minutesAgo(3) };
  const available: TableState = { status: "available", partyId: null, since: minutesAgo(1) };

  it("guests left: occupied → cleaning (and forgets the party)", () => {
    expect(changeTable(occupied, { kind: "guests-left" }, ISO)).toEqual({
      ok: true,
      state: { status: "cleaning", partyId: null, since: ISO, heldFor: null, heldAt: null },
    });
  });

  it("mark clean: cleaning → available", () => {
    expect(changeTable(cleaning, { kind: "clean" }, ISO)).toEqual({
      ok: true,
      state: { status: "available", partyId: null, since: ISO, heldFor: null, heldAt: null },
    });
  });

  it("seat: → occupied by that party", () => {
    expect(changeTable(available, { kind: "seat", partyId: "alex", notifiedHere: new Set(), waiting: new Set() }, ISO)).toEqual({
      ok: true,
      state: { status: "occupied", partyId: "alex", since: ISO, heldFor: null, heldAt: null },
    });
  });

  it("hold: claims a free table unless another party really holds it", () => {
    const none = new Set<string>();
    const waiting = new Set(["alex", "sam"]);
    const held = changeTable(available, { kind: "hold", partyId: "alex", notifiedHere: none, waiting }, ISO);
    expect(held).toEqual({ ok: true, state: { ...available, heldFor: "alex", heldAt: ISO } });
    const heldState = held.ok ? held.state : available;
    // Fresh hold (Alex's notify still in flight): blocked.
    expect(changeTable(heldState, { kind: "hold", partyId: "sam", notifiedHere: none, waiting }, ISO)).toEqual({
      ok: false,
      reason: "held",
      heldFor: "alex",
    });
    const later = new Date(NOW + 60_000).toISOString();
    // A minute later Alex was notified for this table: still blocked.
    expect(changeTable(heldState, { kind: "hold", partyId: "sam", notifiedHere: new Set(["alex"]), waiting }, later)).toMatchObject({
      ok: false,
      reason: "held",
    });
    // A minute later and Alex was never notified for it (crashed request, or Alex left): stale, Sam gets it.
    expect(changeTable(heldState, { kind: "hold", partyId: "sam", notifiedHere: none, waiting }, later)).toEqual({
      ok: true,
      state: { ...available, heldFor: "sam", heldAt: later },
    });
    // Fresh, but Alex already left the line: not blocked.
    expect(changeTable(heldState, { kind: "hold", partyId: "sam", notifiedHere: none, waiting: new Set(["sam"]) }, ISO).ok).toBe(true);
    expect(changeTable(occupied, { kind: "hold", partyId: "sam", notifiedHere: none, waiting }, ISO)).toEqual({
      ok: false,
      reason: "wrong_status",
    });
  });

  it("release only drops our own hold; unseat only undoes our own seat", () => {
    const heldByAlex = { ...available, heldFor: "alex" };
    expect(changeTable(heldByAlex, { kind: "release", partyId: "alex" }, ISO)).toEqual({ ok: true, state: { ...available, heldFor: null, heldAt: null } });
    expect(changeTable(heldByAlex, { kind: "release", partyId: "sam" }, ISO)).toEqual({ ok: true, state: heldByAlex });
    const seated = { status: "occupied" as const, partyId: "alex", since: ISO, heldFor: null, heldAt: null };
    expect(changeTable(seated, { kind: "unseat", partyId: "alex", previous: heldByAlex }, ISO)).toEqual({ ok: true, state: heldByAlex });
    expect(changeTable(seated, { kind: "unseat", partyId: "sam", previous: heldByAlex }, ISO)).toEqual({ ok: true, state: seated });
  });

  it("seat ignores a stale hold (holder left, or never notified for it)", () => {
    const old = new Date(NOW - 60_000).toISOString();
    const staleHold = { ...available, heldFor: "gone", heldAt: old };
    expect(changeTable(staleHold, { kind: "seat", partyId: "alex", notifiedHere: new Set(), waiting: new Set() }, ISO).ok).toBe(true);
    // ...but a hold whose party was notified for this table still blocks.
    expect(changeTable(staleHold, { kind: "seat", partyId: "alex", notifiedHere: new Set(["gone"]), waiting: new Set() }, ISO)).toEqual({
      ok: false,
      reason: "wrong_status",
    });
  });

  it("seat refuses a table held for, or occupied by, someone else", () => {
    const heldForSam = { ...available, heldFor: "sam", heldAt: ISO };
    expect(changeTable(heldForSam, { kind: "seat", partyId: "alex", notifiedHere: new Set(["sam"]), waiting: new Set() }, ISO)).toEqual({ ok: false, reason: "wrong_status" });
    expect(changeTable(occupied, { kind: "seat", partyId: "alex", notifiedHere: new Set(), waiting: new Set() }, ISO)).toEqual({ ok: false, reason: "wrong_status" });
    expect(changeTable(cleaning, { kind: "seat", partyId: "alex", notifiedHere: new Set(), waiting: new Set() }, ISO)).toEqual({ ok: false, reason: "wrong_status" });
    // Held for the same party, or seating them again: fine.
    expect(changeTable(heldForSam, { kind: "seat", partyId: "sam", notifiedHere: new Set(), waiting: new Set() }, ISO).ok).toBe(true);
    expect(changeTable(occupied, { kind: "seat", partyId: "p1", notifiedHere: new Set(), waiting: new Set() }, ISO)).toEqual({ ok: true, state: occupied });
  });

  it("refuses out-of-order steps", () => {
    expect(changeTable(available, { kind: "guests-left" }, ISO)).toEqual({ ok: false, reason: "wrong_status" });
    expect(changeTable(cleaning, { kind: "guests-left" }, ISO)).toEqual({ ok: false, reason: "wrong_status" });
    expect(changeTable(occupied, { kind: "clean" }, ISO)).toEqual({ ok: false, reason: "wrong_status" });
    expect(changeTable(available, { kind: "clean" }, ISO)).toEqual({ ok: false, reason: "wrong_status" });
  });
});

describe("bestPartyFor (fewest empty seats within 2, ties → first in line)", () => {
  const two = { id: "two", size: 2 };
  const three = { id: "three", size: 3 };
  const six = { id: "six", size: 6 };

  it("prefers the party of 3 over the party of 2 for a 4-seat table", () => {
    expect(bestPartyFor(4, [two, three, six])).toBe(three);
  });

  it("keeps line order between equally good fits", () => {
    const threeLater = { id: "three-later", size: 3 };
    expect(bestPartyFor(4, [two, three, threeLater])).toBe(three);
  });

  it("falls back to the first party that fits when nobody is within 2 seats", () => {
    const one = { id: "one", size: 1 };
    expect(bestPartyFor(6, [one, two, { id: "seven", size: 7 }])).toBe(one);
  });

  it("returns null when nobody fits", () => {
    expect(bestPartyFor(2, [three, six])).toBeNull();
    expect(bestPartyFor(4, [])).toBeNull();
  });
});

describe("tableSuggestions", () => {
  const states = {
    ...demoTableStates(TABLES, NOW),
    T2: { status: "occupied" as const, partyId: null, since: minutesAgo(5) },
    T5: { status: "available" as const, partyId: null, since: minutesAgo(1) },
  };

  it("suggests the best waiting party for each free table", () => {
    const parties = [party("two", 2, { joinedAt: minutesAgo(20) }), party("three", 3, { joinedAt: minutesAgo(15) }), party("six", 6)];
    const suggestions = tableSuggestions(tableViews(TABLES, states, parties, NOW), parties);
    expect(suggestions.map((s) => [s.table.id, s.party?.id])).toEqual([["T5", "three"]]);
  });

  it("says no one fits when the line is only big parties", () => {
    const parties = [party("eight", 8)];
    const suggestions = tableSuggestions(tableViews(TABLES, states, parties, NOW), parties);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].party).toBeNull();
  });

  it("skips tables already held for a notified party, and parties already promised one", () => {
    const parties = [
      party("held", 4, { status: "notified", notifiedAt: minutesAgo(1), tableId: "T5" }),
      party("three", 3),
    ];
    const heldStates = { ...states, T5: { ...states.T5, heldFor: "held" } };
    const views = tableViews(TABLES, heldStates, parties, NOW);
    expect(views.find((t) => t.id === "T5")?.reservedFor).toEqual({ partyId: "held", name: "held", size: 4 });
    expect(tableSuggestions(views, parties)).toEqual([]);
  });

  it("never suggests the same party for two tables", () => {
    const twoFree = { ...states, T6: { status: "available" as const, partyId: null, since: minutesAgo(1) } };
    const parties = [party("three", 3)];
    const suggestions = tableSuggestions(tableViews(TABLES, twoFree, parties, NOW), parties);
    expect(suggestions.map((s) => s.party?.id ?? null)).toEqual(["three", null]);
  });
});

describe("tableOptionsFor (host's Which table? picker)", () => {
  const free = { status: "available" as const, partyId: null, since: minutesAgo(1) };
  const states = { ...demoTableStates(TABLES, NOW), T2: free, T5: free, T9: free, T11: free };

  it("lists free tables that fit, best fit (fewest empty seats) first", () => {
    const views = tableViews(TABLES, states, [], NOW);
    expect(tableOptionsFor(3, "p", views).map((t) => t.id)).toEqual(["T5", "T9", "T11"]);
    expect(tableOptionsFor(2, "p", views).map((t) => t.id)).toEqual(["T2", "T5", "T9", "T11"]);
    expect(tableOptionsFor(8, "p", views).map((t) => t.id)).toEqual(["T11"]);
  });

  it("is empty when nothing free fits", () => {
    const views = tableViews(TABLES, { ...demoTableStates(TABLES, NOW), T2: free }, [], NOW); // only T2 (2 seats) free
    expect(tableOptionsFor(4, "p", views)).toEqual([]);
  });

  it("leaves out tables held for someone else, but keeps one held for this party", () => {
    const parties = [party("sam", 3, { status: "notified", notifiedAt: minutesAgo(1), tableId: "T5" })];
    const held = { ...states, T5: { ...states.T5, heldFor: "sam" } };
    const views = tableViews(TABLES, held, parties, NOW);
    expect(tableOptionsFor(3, "alex", views).map((t) => t.id)).toEqual(["T9", "T11"]);
    expect(tableOptionsFor(3, "sam", views).map((t) => t.id)).toEqual(["T5", "T9", "T11"]);
  });

  it("ties on empty seats go to the lower table number", () => {
    const twoFourTops = { ...states, T6: free };
    const views = tableViews(TABLES, twoFourTops, [], NOW);
    expect(tableOptionsFor(4, "p", views).slice(0, 2).map((t) => t.id)).toEqual(["T5", "T6"]);
  });
});
