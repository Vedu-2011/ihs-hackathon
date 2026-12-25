// The one place a wait is worked out from the whole room: the line, the tables and tonight's pace.
// Pure, so the join page (browser) and every server route quote exactly the same thing.

import { estimateWait, notBefore, SHORTEST_MEAL_MINUTES, turnIntervalMinutes, type WaitRange } from "./estimate";
import { activeInOrder } from "./line";
import type { Party } from "./party";
import { DEMO_SLUG, type TableDef } from "./restaurants";
import { tableViews, type TableStates } from "./tables";

// A table once everyone in line has had their turn: free now (`open`), or the soonest it could be.
type Spot = { seats: number; open: boolean; freeIn: number };

// What a new guest needs to see their wait before joining. No names in here: it is sent to anyone.
export type WaitInfo = {
  partiesInLine: number;
  turnIntervalMinutes: number;
  spots: Spot[];
  // Seats at the biggest table in the room.
  biggestTable: number;
};

const TABLE_FREE: WaitRange = { low: 1, high: 1, mid: 1, tableFree: true };

// The map can only be trusted if the host uses it. When one of the last few parties was seated
// without a table, "free" on the map may not be free in the room, so no table is promised.
const MAP_SAMPLE = 5;
// With nobody seated on record, a restaurant is either new or its guests' records are gone (30 days after
// they joined). Then the map counts only if a saved table changed, or was first saved, in this time.
// A day less than 30, so a table that changed while the last guest waited can't outlast their record.
const MAP_QUIET_MS = 29 * 24 * 60 * 60_000;
function mapIsUsed(parties: Party[], states: TableStates, now: number): boolean {
  const seated = parties.filter((p) => p.seatedAt !== null);
  if (seated.length === 0) return Object.values(states).some((t) => now - new Date(t.since).getTime() < MAP_QUIET_MS);
  return seated
    .sort((a, b) => b.seatedAt!.localeCompare(a.seatedAt!))
    .slice(0, MAP_SAMPLE)
    .every((p) => Boolean(p.tableId));
}

// Every table with the soonest it could take someone. Guests just seated stay SHORTEST_MEAL_MINUTES at
// least. Without a party on record (the demo's opening floor) nobody knows when they sat down.
function spotsNow(parties: Party[], tables: TableDef[], states: TableStates, now: number): Spot[] {
  const trusted = mapIsUsed(parties, states, now);
  return tableViews(tables, states, parties, now).map((t) => {
    const sitting = t.status === "occupied" && t.partyId !== null;
    const eaten = sitting ? (now - new Date(t.since).getTime()) / 60_000 : SHORTEST_MEAL_MINUTES;
    return {
      seats: t.seats,
      open: trusted && t.status === "available" && !t.reservedFor,
      freeIn: t.reservedFor ? SHORTEST_MEAL_MINUTES : Math.max(0, Math.ceil(SHORTEST_MEAL_MINUTES - eaten)),
    };
  });
}

// The best table for a party: free now, then soonest, then smallest.
function bestSpot(spots: Spot[], size: number): Spot | undefined {
  return spots
    .filter((s) => s.seats >= size)
    .sort((a, b) => Number(b.open) - Number(a.open) || a.freeIn - b.freeIn || a.seats - b.seats)[0];
}

function readRoom(parties: Party[], tables: TableDef[], states: TableStates, now: number) {
  const line = activeInOrder(parties);
  const spots = spotsNow(parties, tables, states, now);

  // Everyone in line takes the best table for them, first come first served, and sits there a while.
  // A party that was already told a table is not counted again: that table is held.
  const taken = new Map<string, Spot>();
  for (const party of line) {
    if (party.status === "notified" && tables.some((t) => t.id === party.tableId)) continue;
    const spot = bestSpot(spots, party.size);
    if (!spot) continue;
    taken.set(party.id, { ...spot });
    spot.open = false;
    spot.freeIn += SHORTEST_MEAL_MINUTES;
  }

  // The sample line seats its own guests on a timer: that isn't anyone's pace.
  const seatedTimes = parties.flatMap((p) => (p.seatedAt && !p.sample ? [p.seatedAt] : []));
  // Nobody works at the sample restaurant, so how long people waited there says nothing about its pace.
  const real = parties.filter((p) => p.restaurantSlug !== DEMO_SLUG);
  const first = activeInOrder(real)[0];
  const turn = turnIntervalMinutes(seatedTimes, now, {
    tables: tables.length,
    waitingSince: first?.joinedAt ?? null,
    stays: real.flatMap((p) => (p.seatedAt ? [{ joinedAt: p.joinedAt, seatedAt: p.seatedAt }] : [])),
  });
  return { line, spots, taken, turn };
}

function quote(position: number, size: number, turn: number, spot: Spot | undefined): WaitRange {
  if (spot?.open) return TABLE_FREE;
  return notBefore(estimateWait(position, size, turn), spot?.freeIn ?? 0);
}

export function waitInfo(parties: Party[], tables: TableDef[], states: TableStates, now: number): WaitInfo {
  const { line, spots, turn } = readRoom(parties, tables, states, now);
  return { partiesInLine: line.length, turnIntervalMinutes: turn, spots, biggestTable: biggestTable(tables) };
}

export function biggestTable(tables: TableDef[]): number {
  return Math.max(0, ...tables.map((t) => t.seats));
}

// The wait for a new party of `size` that joins at the back of the line. Null when no table seats them:
// the host has to work something out, so any time would be made up.
export function quoteFor(info: WaitInfo, size: number): WaitRange | null {
  if (size > info.biggestTable) return null;
  return quote(info.partiesInLine + 1, size, info.turnIntervalMinutes, bestSpot(info.spots, size));
}

// Told "a table is free", a guest expects to be called about now. After this many minutes they are late.
export const TABLE_FREE_MINUTES = 5;

// Whole minutes a party has waited past the top of the range it was told, counted from when it was told.
// Null while it hasn't, or once it was called.
function minutesOver({ status, quotedRange }: Party, now: number): number | null {
  if (status !== "waiting" || !quotedRange) return null;
  const top = quotedRange.tableFree ? TABLE_FREE_MINUTES : quotedRange.high;
  const over = Math.floor((now - new Date(quotedRange.at).getTime()) / 60_000) - top;
  return over > 0 ? over : null;
}

export type LineEntry = Party & { position: number; estimate: WaitRange | null; overBy: number | null };

// Everyone in line with their position and current estimate. No estimate for a party no table seats.
export function lineWithEstimates(parties: Party[], tables: TableDef[], states: TableStates, now: number): LineEntry[] {
  const { line, taken, turn } = readRoom(parties, tables, states, now);
  const biggest = biggestTable(tables);
  return line.map((party, index) => {
    const fits = party.size <= biggest;
    return {
      ...party,
      position: index + 1,
      estimate: fits ? quote(index + 1, party.size, turn, taken.get(party.id)) : null,
      overBy: fits ? minutesOver(party, now) : null,
    };
  });
}
