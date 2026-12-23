import { describe, expect, it } from "vitest";
import { canPlace, checkPlaces, defaultPlaces, GRID_COLS, MAX_ROWS, resolvePlaces, roomRows, stepPlace, tableSize, type Places } from "./floor";
import { DEMO_RESTAURANT, type TableDef } from "./restaurants";

const make = (...seats: number[]): TableDef[] => seats.map((s, i) => ({ id: `T${i + 1}`, number: i + 1, seats: s }));
const TABLES = DEMO_RESTAURANT.tables;

// Every table has a place, inside the room, on top of nobody.
function expectTidy(tables: TableDef[], places: Places) {
  expect(Object.keys(places).sort()).toEqual(tables.map((t) => t.id).sort());
  for (const t of tables) expect(canPlace(t, places[t.id], tables, places), t.id).toBe(true);
}

describe("default room", () => {
  it("is tidy for the demo", () => expectTidy(TABLES, defaultPlaces(TABLES)));
  it("is tidy for one table and for a very big restaurant", () => {
    expectTidy(make(2), defaultPlaces(make(2)));
    const big = make(...Array.from({ length: 80 }, (_, i) => [2, 4, 6, 8][i % 4]));
    expectTidy(big, defaultPlaces(big));
  });
  it("handles no tables", () => {
    expect(defaultPlaces([])).toEqual({});
    expect(roomRows([], {})).toBe(3);
  });
});

describe("resolvePlaces (tables changed since the room was saved)", () => {
  it("keeps saved places, drops removed tables, gives new ones a free spot", () => {
    const saved = { T1: { x: 10, y: 9 }, T9: { x: 0, y: 0 } };
    const tables = make(2, 4);
    const places = resolvePlaces(tables, saved);
    expect(places.T1).toEqual({ x: 10, y: 9 });
    expect(places.T9).toBeUndefined();
    expectTidy(tables, places);
  });
  it("moves a table whose saved place no longer works", () => {
    const tables = make(2, 2);
    expectTidy(tables, resolvePlaces(tables, { T1: { x: 0, y: 0 }, T2: { x: 1, y: 1 } }));
    expectTidy(tables, resolvePlaces(tables, { T1: { x: 0, y: 0 }, T2: { x: 99, y: 0 } }));
  });
});

describe("stepPlace (arrow keys)", () => {
  const tables = make(2, 2);
  const places = { T1: { x: 0, y: 0 }, T2: { x: 4, y: 0 } };
  it("moves one cell", () => expect(stepPlace(tables[0], "right", tables, places, 10)).toEqual({ x: 1, y: 0 }));
  it("slides past a table in the way", () => {
    expect(stepPlace(tables[0], "right", tables, { ...places, T1: { x: 1, y: 0 } }, 10)).toEqual({ x: 7, y: 0 });
  });
  it("stops at the walls", () => {
    expect(stepPlace(tables[0], "left", tables, places, 10)).toBeNull();
    expect(stepPlace(tables[0], "up", tables, places, 10)).toBeNull();
    expect(stepPlace(tables[0], "down", tables, places, 3)).toBeNull();
  });
});

describe("checkPlaces (a room sent by a browser)", () => {
  const tables = make(2, 4);
  it("accepts a good room and ignores removed tables", () => {
    const result = checkPlaces({ T1: { x: 0, y: 0 }, T2: { x: 5, y: 2 }, T7: { x: 0, y: 0 } }, tables);
    expect(result).toEqual({ ok: true, places: { T1: { x: 0, y: 0 }, T2: { x: 5, y: 2 } } });
  });
  it("refuses overlaps, tables outside the room and junk", () => {
    const bad: unknown[] = [
      { T1: { x: 0, y: 0 }, T2: { x: 2, y: 2 } },
      { T1: { x: GRID_COLS - 1, y: 0 } },
      { T1: { x: 0, y: MAX_ROWS } },
      { T1: { x: 0.5, y: 0 } },
      { T1: { x: -1, y: 0 } },
      { T1: null },
      { T1: { x: "0", y: 0 } },
      null, [], "room",
    ];
    for (const places of bad) expect(checkPlaces(places, tables).ok, JSON.stringify(places)).toBe(false);
  });
  it("sizes tables by seats", () => {
    expect([1, 2, 4, 6, 8, 20].map((s) => tableSize(s).w)).toEqual([3, 3, 4, 5, 6, 6]);
  });
});
