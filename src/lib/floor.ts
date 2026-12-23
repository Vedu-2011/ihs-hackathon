// The room map: where each table stands on a snap grid. Pure and browser-safe, so the editor and
// the server use the same rules (inside the room, no table on top of another).

import type { TableDef } from "./restaurants";

export type Place = { x: number; y: number }; // top-left cell
export type Places = Record<string, Place>; // table id → place

// What the store keeps. `version` goes up by one with every save, so a host who started from an
// older version can't silently undo someone else's room. 0 = never saved (default layout).
export type FloorLayout = { version: number; places: Places };

export const GRID_COLS = 16;
export const MAX_ROWS = 200;
const TABLE_ROWS = 3;

export type Direction = "up" | "down" | "left" | "right";
const STEP: Record<Direction, Place> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// Cells a table covers: bigger parties get a wider table.
export function tableSize(seats: number): { w: number; h: number } {
  return { w: seats <= 2 ? 3 : seats <= 4 ? 4 : seats <= 6 ? 5 : 6, h: TABLE_ROWS };
}

type Seated = Pick<TableDef, "id" | "seats">;

const inRoom = (seats: number, { x, y }: Place) => {
  const { w, h } = tableSize(seats);
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x + w <= GRID_COLS && y + h <= MAX_ROWS;
};

// `gap` = empty cells that must stay between the two tables.
function overlaps(a: Place, aSeats: number, b: Place, bSeats: number, gap = 0): boolean {
  const sa = tableSize(aSeats);
  const sb = tableSize(bSeats);
  return a.x < b.x + sb.w + gap && b.x < a.x + sa.w + gap && a.y < b.y + sb.h + gap && b.y < a.y + sa.h + gap;
}

// Can `table` stand at `place`, given where the other tables are?
export function canPlace(table: Seated, place: Place, tables: Seated[], places: Places, gap = 0): boolean {
  return (
    inRoom(table.seats, place) &&
    tables.every((t) => t.id === table.id || !places[t.id] || !overlaps(place, table.seats, places[t.id], t.seats, gap))
  );
}

// Tidy rows in table order, one empty cell between tables, each row centered.
export function defaultPlaces(tables: Seated[]): Places {
  const rows: Seated[][] = [];
  let used = GRID_COLS + 1;
  for (const table of tables) {
    const { w } = tableSize(table.seats);
    if (used + 1 + w > GRID_COLS) {
      rows.push([]);
      used = -1;
    }
    rows[rows.length - 1].push(table);
    used += 1 + w;
  }
  const places: Places = {};
  rows.forEach((row, i) => {
    const width = row.reduce((sum, t) => sum + tableSize(t.seats).w, row.length - 1);
    let x = Math.floor((GRID_COLS - width) / 2);
    for (const table of row) {
      places[table.id] = { x, y: i * (TABLE_ROWS + 1) };
      x += tableSize(table.seats).w + 1;
    }
  });
  return places;
}

function firstFreeSpot(table: Seated, tables: Seated[], places: Places): Place | null {
  for (let y = 0; y < MAX_ROWS; y++) {
    for (let x = 0; x < GRID_COLS; x++) {
      if (canPlace(table, { x, y }, tables, places, 1)) return { x, y };
    }
  }
  return null;
}

// A place for every table the restaurant has now. Saved places win; a table added since the save
// (or whose saved place no longer works) goes to the first free spot; removed tables are dropped.
export function resolvePlaces(tables: Seated[], saved: Places): Places {
  const places: Places = {};
  for (const table of tables) {
    const place = Object.hasOwn(saved, table.id) ? saved[table.id] : undefined;
    if (place && canPlace(table, place, tables, places)) places[table.id] = { x: place.x, y: place.y };
  }
  if (Object.keys(places).length === 0) return defaultPlaces(tables);
  for (const table of tables) {
    if (places[table.id]) continue;
    const spot = firstFreeSpot(table, tables, places);
    if (!spot) return defaultPlaces(tables); // a room with no space left: start tidy again
    places[table.id] = spot;
  }
  return places;
}

export function samePlaces(tables: { id: string }[], a: Places, b: Places): boolean {
  return tables.every((t) => a[t.id]?.x === b[t.id]?.x && a[t.id]?.y === b[t.id]?.y);
}

// Rows the room needs right now.
export function roomRows(tables: Seated[], places: Places): number {
  return Math.max(TABLE_ROWS, ...tables.map((t) => (places[t.id]?.y ?? 0) + TABLE_ROWS));
}

// One keyboard or arrow-button step. Slides past tables in the way to the next open spot;
// null = nothing open in that direction before the wall.
export function stepPlace(table: Seated, direction: Direction, tables: Seated[], places: Places, maxRows: number): Place | null {
  const { x: dx, y: dy } = STEP[direction];
  let { x, y } = places[table.id];
  while (true) {
    x += dx;
    y += dy;
    if (!inRoom(table.seats, { x, y }) || y + TABLE_ROWS > maxRows) return null;
    if (canPlace(table, { x, y }, tables, places)) return { x, y };
  }
}

export type CheckedPlaces = { ok: true; places: Places } | { ok: false; error: string };

// Checks a room sent by a browser. Tables that were removed meanwhile are ignored, and ones that
// were added meanwhile get a free spot, so the owner changing tables never breaks a save.
export function checkPlaces(input: unknown, tables: TableDef[]): CheckedPlaces {
  const bad = { ok: false as const, error: "Something's off with that room. Please try again." };
  if (typeof input !== "object" || input === null || Array.isArray(input)) return bad;
  const sent = input as Record<string, unknown>;
  const places: Places = {};
  for (const table of tables) {
    if (!Object.hasOwn(sent, table.id)) continue;
    const { x, y } = (sent[table.id] ?? {}) as Partial<Place>;
    if (typeof x !== "number" || typeof y !== "number") return bad;
    if (!inRoom(table.seats, { x, y })) return { ok: false, error: `Table ${table.number} is outside the room.` };
    if (!canPlace(table, { x, y }, tables, places)) {
      return { ok: false, error: `Table ${table.number} is on top of another table. Move it and save again.` };
    }
    places[table.id] = { x, y };
  }
  return { ok: true, places: resolvePlaces(tables, places) };
}
