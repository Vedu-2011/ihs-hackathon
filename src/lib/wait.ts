// The one place a wait is worked out from the whole room: the line, the tables and tonight's pace.
// Pure, so the join page (browser) and every server route quote exactly the same thing.

import { estimateWait, turnIntervalMinutes, type WaitRange } from "./estimate";
import { activeInOrder } from "./line";
import type { Party } from "./party";
import type { TableDef } from "./restaurants";
import { tableViews, type TableStates } from "./tables";

// What a new guest needs to see their wait before joining. No names in here: it is sent to anyone.
export type WaitInfo = {
  partiesInLine: number;
  turnIntervalMinutes: number;
  // Seats at each free table nobody ahead will take.
  openTables: number[];
  // Seats at the biggest table in the room.
  biggestTable: number;
};

const TABLE_FREE: WaitRange = { low: 1, high: 1, mid: 1, tableFree: true };

// The map can only promise a table if the host uses it. When one of the last few parties was seated
// without a table, "free" on the map may not be free in the room, so no table is promised.
const MAP_SAMPLE = 5;
function mapIsUsed(parties: Party[]): boolean {
  return parties
    .filter((p) => p.seatedAt !== null)
    .sort((a, b) => b.seatedAt!.localeCompare(a.seatedAt!))
    .slice(0, MAP_SAMPLE)
    .every((p) => Boolean(p.tableId));
}

function readRoom(parties: Party[], tables: TableDef[], states: TableStates, now: number) {
  const line = activeInOrder(parties);
  const open = mapIsUsed(parties)
    ? tableViews(tables, states, parties, now)
        .filter((t) => t.status === "available" && !t.reservedFor)
        .map((t) => t.seats)
        .sort((a, b) => a - b)
    : [];

  // Everyone in line takes the smallest free table they fit at, first come first served. A party
  // that was already told a table is not counted again: that table is held.
  const hasTable = new Set<string>();
  for (const party of line) {
    if (party.status === "notified" && party.tableId) continue;
    const spot = open.findIndex((seats) => seats >= party.size);
    if (spot === -1) continue;
    open.splice(spot, 1);
    hasTable.add(party.id);
  }

  const seatedTimes = parties.flatMap((p) => (p.seatedAt ? [p.seatedAt] : []));
  const turn = turnIntervalMinutes(seatedTimes, now, { tables: tables.length, waitingSince: line[0]?.joinedAt ?? null });
  return { line, open, hasTable, turn };
}

export function waitInfo(parties: Party[], tables: TableDef[], states: TableStates, now: number): WaitInfo {
  const { line, open, turn } = readRoom(parties, tables, states, now);
  return { partiesInLine: line.length, turnIntervalMinutes: turn, openTables: open, biggestTable: Math.max(0, ...tables.map((t) => t.seats)) };
}

// The wait for a new party of `size` that joins at the back of the line.
export function quoteFor(info: WaitInfo, size: number): WaitRange {
  if (info.openTables.some((seats) => seats >= size)) return TABLE_FREE;
  return estimateWait(info.partiesInLine + 1, size, info.turnIntervalMinutes);
}

export type LineEntry = Party & { position: number; estimate: WaitRange };

// Everyone in line with their position and current estimate.
export function lineWithEstimates(parties: Party[], tables: TableDef[], states: TableStates, now: number): LineEntry[] {
  const { line, hasTable, turn } = readRoom(parties, tables, states, now);
  return line.map((party, index) => ({
    ...party,
    position: index + 1,
    estimate: hasTable.has(party.id) ? TABLE_FREE : estimateWait(index + 1, party.size, turn),
  }));
}
