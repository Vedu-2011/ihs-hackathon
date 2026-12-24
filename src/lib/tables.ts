// Table state and table suggestions. Pure: callers pass tables, parties and the time.

import { activeInOrder } from "./line";
import type { Party } from "./party";
import type { TableDef } from "./restaurants";

export type TableStatus = "available" | "occupied" | "cleaning";

export type TableState = {
  status: TableStatus;
  // The party sitting there, when we know it (null for guests seated before the demo).
  partyId: string | null;
  // When the table entered this status.
  since: string;
  // Party the host notified for this (still available) table. Claimed atomically before the
  // party is notified, so two hosts can't promise one table to two parties. Missing = null.
  heldFor?: string | null;
  heldAt?: string | null;
};

// A hold only counts while its party really was notified for the table, or for this long
// while that notify is still in flight. So a hold left behind by a crashed request (or by a
// party who left) frees itself instead of blocking the table until Reset.
export const HOLD_GRACE_MS = 30_000;

// Table id → state.
export type TableStates = Record<string, TableState>;

// A table as the host/staff screens see it: definition + state + who it's held for.
export type TableView = TableDef &
  TableState & {
    // Set when a waiting party was notified for this (still available) table.
    reservedFor: { partyId: string; name: string; size: number } | null;
  };

// For the staff role: who a table is held for, without any party's id.
export const withoutPartyIds = (t: TableView): TableView => ({
  ...t,
  partyId: null,
  heldFor: null,
  reservedFor: t.reservedFor && { ...t.reservedFor, partyId: "" },
});

const minutesBefore = (now: number, minutes: number) => new Date(now - minutes * 60_000).toISOString();

// "Reset demo" floor: a busy Friday night with NO free table, so no "Table N is ready" banner
// sits on screen before the presenter starts. T6 and T10 are being cleaned; everything else is
// occupied by guests seated before the demo (so no party id).
export function demoTableStates(tables: TableDef[], now: number): TableStates {
  const cleaning = new Set(["T6", "T10"]);
  return Object.fromEntries(
    tables.map((t, i) => {
      const status: TableStatus = cleaning.has(t.id) ? "cleaning" : "occupied";
      // Spread the "since" times so the floor doesn't look like it all happened at once.
      const since = minutesBefore(now, status === "occupied" ? 12 + ((i * 7) % 40) : status === "cleaning" ? 3 + i : 1);
      return [t.id, { status, partyId: null, since, heldFor: null, heldAt: null }];
    }),
  );
}

// A real restaurant's first floor: every table free.
export function freeTableStates(tables: TableDef[], now: number): TableStates {
  const since = new Date(now).toISOString();
  return Object.fromEntries(tables.map((t) => [t.id, { status: "available", partyId: null, since, heldFor: null, heldAt: null }]));
}

export type TableChange =
  | { kind: "guests-left" } // occupied → cleaning (staff)
  | { kind: "clean" } // cleaning → available (staff)
  // → occupied (host seats a party there). A live hold for another party blocks it (see hold).
  // `notSeated` (see notSeatedAt) lets a half-saved seat free itself.
  | { kind: "seat"; partyId: string; notifiedHere: Set<string>; waiting: Set<string>; notSeated?: Set<string> }
  // Hold an available table for a party about to be notified. A current hold blocks it only if
  // its party was notified for THIS table (`notifiedHere`), or is still waiting (`waiting`) and
  // the hold is younger than HOLD_GRACE_MS (that notify is still in flight). Anything else is stale.
  | { kind: "hold"; partyId: string; notifiedHere: Set<string>; waiting: Set<string>; notSeated?: Set<string> }
  | { kind: "release"; partyId: string } // undo our own hold (the notify didn't go through)
  // Undo a seat that didn't go through: only if the table still has exactly that party.
  | { kind: "unseat"; partyId: string; previous: TableState };

export type TableChangeResult =
  | { ok: true; state: TableState }
  | { ok: false; reason: "wrong_status" | "held"; heldFor?: string };

// Another party whose hold on this table still counts, or null. A hold counts while its
// party was notified for the table, or is still waiting and the hold is fresh (notify in flight).
function liveHolder(
  current: TableState,
  partyId: string,
  notifiedHere: Set<string>,
  waiting: Set<string>,
  now: string,
): string | null {
  const holder = current.heldFor ?? null;
  if (!holder || holder === partyId) return null;
  const fresh = current.heldAt ? new Date(now).getTime() - new Date(current.heldAt).getTime() < HOLD_GRACE_MS : false;
  return notifiedHere.has(holder) || (fresh && waiting.has(holder)) ? holder : null;
}

// A seat saves the table first and the party second. If the database fails in between, the table says
// "occupied" by a party who never sat there. Once that seat can't still be in flight, it counts as a
// hold for them, so the rules for holds above decide whether the table is free.
function withoutHalfSeat(current: TableState, notSeated: Set<string>, now: string): TableState {
  const { status, partyId, since } = current;
  if (status !== "occupied" || !partyId || !notSeated.has(partyId)) return current;
  if (new Date(now).getTime() - new Date(since).getTime() < HOLD_GRACE_MS) return current;
  return { status: "available", partyId: null, since, heldFor: partyId, heldAt: since };
}

// One table's next state, or why the change isn't allowed.
export function changeTable(saved: TableState, change: TableChange, now: string): TableChangeResult {
  const notSeated = change.kind === "seat" || change.kind === "hold" ? change.notSeated : undefined;
  const current = notSeated ? withoutHalfSeat(saved, notSeated, now) : saved;
  if (change.kind === "guests-left") {
    if (current.status !== "occupied") return { ok: false, reason: "wrong_status" };
    return { ok: true, state: { status: "cleaning", partyId: null, since: now, heldFor: null, heldAt: null } };
  }
  if (change.kind === "clean") {
    if (current.status !== "cleaning") return { ok: false, reason: "wrong_status" };
    return { ok: true, state: { status: "available", partyId: null, since: now, heldFor: null, heldAt: null } };
  }
  if (change.kind === "hold") {
    if (current.status !== "available") return { ok: false, reason: "wrong_status" };
    const holder = liveHolder(current, change.partyId, change.notifiedHere, change.waiting, now);
    if (holder) return { ok: false, reason: "held", heldFor: holder };
    return { ok: true, state: { ...current, heldFor: change.partyId, heldAt: now } };
  }
  if (change.kind === "release") {
    const mine = current.status === "available" && current.heldFor === change.partyId;
    return { ok: true, state: mine ? { ...current, heldFor: null, heldAt: null } : current };
  }
  if (change.kind === "unseat") {
    const stillOurs = current.status === "occupied" && current.partyId === change.partyId;
    return { ok: true, state: stillOurs ? change.previous : current };
  }
  // Seat: only on a free table that is unheld or held for this same party (a stale host
  // tab must not take a table that was promised to someone else). Seating again is a no-op.
  if (current.status === "occupied" && current.partyId === change.partyId) return { ok: true, state: current };
  if (current.status !== "available") return { ok: false, reason: "wrong_status" };
  if (liveHolder(current, change.partyId, change.notifiedHere, change.waiting, now)) {
    return { ok: false, reason: "wrong_status" };
  }
  return { ok: true, state: { status: "occupied", partyId: change.partyId, since: now, heldFor: null, heldAt: null } };
}

// Parties still in line that were notified for this table (the holds that really count).
export function notifiedFor(tableId: string, parties: Party[]): Set<string> {
  return new Set(activeInOrder(parties).filter((p) => p.status === "notified" && p.tableId === tableId).map((p) => p.id));
}

// Parties still waiting (a hold of theirs may be a notify in flight).
export function waitingIds(parties: Party[]): Set<string> {
  return new Set(activeInOrder(parties).filter((p) => p.status === "waiting").map((p) => p.id));
}

// Parties we know about who are not sitting at this table (in line, gone, or seated elsewhere).
export function notSeatedAt(tableId: string, parties: Party[]): Set<string> {
  return new Set(parties.filter((p) => !(p.status === "seated" && p.tableId === tableId)).map((p) => p.id));
}

// Tables with guests at them, or held for a party that is still coming. A hold left behind by a
// party who cancelled doesn't count, so the owner can still remove that table.
export function busyTableIds(states: TableStates, parties: Party[], now: string): Set<string> {
  const waiting = waitingIds(parties);
  // They sat down between the floor being read and the parties being read.
  const justSat = (id: string, holder: string) =>
    parties.some((p) => p.id === holder && p.status === "seated" && p.tableId === id);
  const busy = Object.entries(states)
    .map(([id, state]) => [id, withoutHalfSeat(state, notSeatedAt(id, parties), now)] as const)
    .filter(
      ([id, state]) =>
        state.status === "occupied" ||
        (state.heldFor && justSat(id, state.heldFor)) || liveHolder(state, "", notifiedFor(id, parties), waiting, now) !== null,
    );
  return new Set(busy.map(([id]) => id));
}

// Joins definitions with state, and marks available tables held for a party that was
// notified for them and is still in line.
export function tableViews(tables: TableDef[], states: TableStates, parties: Party[], now: number): TableView[] {
  const active = new Map(activeInOrder(parties).map((p) => [p.id, p]));
  return tables.map((t) => {
    const at = new Date(now).toISOString();
    const saved = states[t.id] ?? { status: "available" as const, partyId: null, since: at };
    const state = withoutHalfSeat(saved, notSeatedAt(t.id, parties), at);
    const candidate = state.status === "available" && state.heldFor ? active.get(state.heldFor) : undefined;
    const holder = candidate?.status === "notified" && candidate.tableId === t.id ? candidate : undefined;
    return {
      ...t,
      ...state,
      reservedFor: holder ? { partyId: holder.id, name: holder.name, size: holder.size } : null,
    };
  });
}

// How many empty seats a table can be left with and still count as a good fit.
export const FIT_SLACK = 2;

// Best waiting party for a table with `seats` seats, from `waiting` in line order:
// among parties that fit with at most 2 empty seats, the one leaving the fewest empty
// seats (ties: whoever joined first); otherwise the first party that fits; otherwise null.
export function bestPartyFor<P extends { size: number }>(seats: number, waiting: P[]): P | null {
  let best: P | null = null;
  for (const p of waiting) {
    const empty = seats - p.size;
    if (empty < 0 || empty > FIT_SLACK) continue;
    if (best === null || empty < seats - best.size) best = p;
  }
  return best ?? waiting.find((p) => p.size <= seats) ?? null;
}

// picked = the host chose this party with "Pick someone else" (instead of the best fit).
export type TableSuggestion = { table: TableView; party: Party | null; picked?: boolean };

// Host overrides from "Pick someone else": table id → party id.
export type TablePicks = Record<string, string>;

// The host picks `partyId` for `tableId`. The latest pick wins: that party is taken off any
// other table it was picked for, so one party is never picked for two tables.
export function withPick(picks: TablePicks, tableId: string, partyId: string): TablePicks {
  const rest = Object.fromEntries(Object.entries(picks).filter(([, id]) => id !== partyId));
  return { ...rest, [tableId]: partyId };
}

// Parties still waiting and not already promised a table, in line order.
const waitingPool = (parties: Party[]) => activeInOrder(parties).filter((p) => p.status === "waiting" && !p.tableId);

// One suggestion per free (available, not held) table, in table order. A party is suggested
// for at most one table. The host's picks come first; a pick only counts while that party is
// still waiting and fits the table (otherwise the table falls back to its best fit).
export function tableSuggestions(views: TableView[], parties: Party[], picks: TablePicks = {}): TableSuggestion[] {
  const pool = waitingPool(parties);
  const free = views.filter((t) => t.status === "available" && !t.reservedFor);

  const chosen = new Map<string, Party>();
  for (const table of free) {
    const party = pool.find((p) => p.id === picks[table.id] && p.size <= table.seats);
    if (!party) continue;
    chosen.set(table.id, party);
    pool.splice(pool.indexOf(party), 1);
  }

  return free.map((table) => {
    const picked = chosen.get(table.id);
    if (picked) return { table, party: picked, picked: true };
    const party = bestPartyFor(table.seats, pool);
    if (party) pool.splice(pool.indexOf(party), 1);
    return { table, party };
  });
}

// Every waiting party that fits this table, for "Pick someone else": best fit (fewest empty
// seats) first, then line order.
export function partiesThatFit(table: { seats: number }, parties: Party[]): Party[] {
  return waitingPool(parties)
    .filter((p) => p.size <= table.seats)
    .sort((a, b) => table.seats - a.size - (table.seats - b.size));
}

// Free tables a party of `size` can sit at (available, not held for someone else), best fit
// first: fewest empty seats, then lowest table number. Used by the host's "Which table?" picker.
export function tableOptionsFor(size: number, partyId: string, views: TableView[]): TableView[] {
  return views
    .filter(
      (t) =>
        t.status === "available" && t.seats >= size && (!t.reservedFor || t.reservedFor.partyId === partyId),
    )
    .sort((a, b) => a.seats - size - (b.seats - size) || a.number - b.number);
}

// Why a party can't be dropped on this table right now, in words for the host; null = they can.
// Only spares a pointless request: the Seat and Notify routes check all of this again.
export function whyNotHere(party: Party, table: TableView, views: TableView[]): string | null {
  if (party.tableId && party.tableId !== table.id) {
    const told = views.find((t) => t.id === party.tableId);
    // No such table = the owner removed it after they were told, so any free table will do.
    if (told) return `${party.name} was already told Table ${told.number}.`;
  }
  if (table.status === "occupied") return `Table ${table.number} is taken.`;
  if (table.status === "cleaning") return `Table ${table.number} is still being cleaned.`;
  if (table.reservedFor && table.reservedFor.partyId !== party.id) {
    return `Table ${table.number} is held for ${table.reservedFor.name}.`;
  }
  if (party.size > table.seats) return `Table ${table.number} seats ${table.seats}, too small for a party of ${party.size}.`;
  return null;
}
