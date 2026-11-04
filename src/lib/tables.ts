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

const minutesBefore = (now: number, minutes: number) => new Date(now - minutes * 60_000).toISOString();

// "Reset demo" floor: a realistic Friday-night mix. Most tables occupied, two being
// cleaned, one free (a 2-top). Occupied tables have no party: they were seated before the demo.
export function demoTableStates(tables: TableDef[], now: number): TableStates {
  const cleaning = new Set(["T6", "T10"]);
  const available = new Set(["T2"]);
  return Object.fromEntries(
    tables.map((t, i) => {
      const status: TableStatus = available.has(t.id) ? "available" : cleaning.has(t.id) ? "cleaning" : "occupied";
      // Spread the "since" times so the floor doesn't look like it all happened at once.
      const since = minutesBefore(now, status === "occupied" ? 12 + ((i * 7) % 40) : status === "cleaning" ? 3 + i : 1);
      return [t.id, { status, partyId: null, since, heldFor: null, heldAt: null }];
    }),
  );
}

export type TableChange =
  | { kind: "guests-left" } // occupied → cleaning (staff)
  | { kind: "clean" } // cleaning → available (staff)
  // → occupied (host seats a party there). A live hold for another party blocks it (see hold).
  | { kind: "seat"; partyId: string; notifiedHere: Set<string>; waiting: Set<string> }
  // Hold an available table for a party about to be notified. A current hold blocks it only if
  // its party was notified for THIS table (`notifiedHere`), or is still waiting (`waiting`) and
  // the hold is younger than HOLD_GRACE_MS (that notify is still in flight). Anything else is stale.
  | { kind: "hold"; partyId: string; notifiedHere: Set<string>; waiting: Set<string> }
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

// One table's next state, or why the change isn't allowed.
export function changeTable(current: TableState, change: TableChange, now: string): TableChangeResult {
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

// Joins definitions with state, and marks available tables held for a party that was
// notified for them and is still in line.
export function tableViews(tables: TableDef[], states: TableStates, parties: Party[], now: number): TableView[] {
  const active = new Map(activeInOrder(parties).map((p) => [p.id, p]));
  return tables.map((t) => {
    const state = states[t.id] ?? { status: "available" as const, partyId: null, since: new Date(now).toISOString() };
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

export type TableSuggestion = { table: TableView; party: Party | null };

// One suggestion per free (available, not held) table, in table order. A party is suggested
// for at most one table. Only parties still waiting and not already promised a table count.
export function tableSuggestions(views: TableView[], parties: Party[]): TableSuggestion[] {
  const pool = activeInOrder(parties).filter((p) => p.status === "waiting" && !p.tableId);
  const suggestions: TableSuggestion[] = [];
  for (const table of views) {
    if (table.status !== "available" || table.reservedFor) continue;
    const party = bestPartyFor(table.seats, pool);
    if (party) pool.splice(pool.indexOf(party), 1);
    suggestions.push({ table, party });
  }
  return suggestions;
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
