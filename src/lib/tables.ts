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
};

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
      return [t.id, { status, partyId: null, since, heldFor: null }];
    }),
  );
}

export type TableChange =
  | { kind: "guests-left" } // occupied → cleaning (staff)
  | { kind: "clean" } // cleaning → available (staff)
  | { kind: "seat"; partyId: string } // → occupied (host seats a party there)
  // Hold an available table for a party about to be notified. A hold by a party that is no
  // longer in line (left, removed) doesn't count, so stale holds never block a table.
  | { kind: "hold"; partyId: string; activePartyIds: Set<string> }
  | { kind: "release"; partyId: string } // undo our own hold (the notify didn't go through)
  // Undo a seat that didn't go through: only if the table still has exactly that party.
  | { kind: "unseat"; partyId: string; previous: TableState };

export type TableChangeResult =
  | { ok: true; state: TableState }
  | { ok: false; reason: "wrong_status" | "held"; heldFor?: string };

// One table's next state, or why the change isn't allowed.
export function changeTable(current: TableState, change: TableChange, now: string): TableChangeResult {
  if (change.kind === "guests-left") {
    if (current.status !== "occupied") return { ok: false, reason: "wrong_status" };
    return { ok: true, state: { status: "cleaning", partyId: null, since: now, heldFor: null } };
  }
  if (change.kind === "clean") {
    if (current.status !== "cleaning") return { ok: false, reason: "wrong_status" };
    return { ok: true, state: { status: "available", partyId: null, since: now, heldFor: null } };
  }
  if (change.kind === "hold") {
    if (current.status !== "available") return { ok: false, reason: "wrong_status" };
    const holder = current.heldFor ?? null;
    if (holder && holder !== change.partyId && change.activePartyIds.has(holder)) {
      return { ok: false, reason: "held", heldFor: holder };
    }
    return { ok: true, state: { ...current, heldFor: change.partyId } };
  }
  if (change.kind === "release") {
    const mine = current.status === "available" && current.heldFor === change.partyId;
    return { ok: true, state: mine ? { ...current, heldFor: null } : current };
  }
  if (change.kind === "unseat") {
    const stillOurs = current.status === "occupied" && current.partyId === change.partyId;
    return { ok: true, state: stillOurs ? change.previous : current };
  }
  // Seat: only on a free table that is unheld or held for this same party (a stale host
  // tab must not take a table that was promised to someone else). Seating again is a no-op.
  if (current.status === "occupied" && current.partyId === change.partyId) return { ok: true, state: current };
  const holder = current.heldFor ?? null;
  if (current.status !== "available" || (holder && holder !== change.partyId)) {
    return { ok: false, reason: "wrong_status" };
  }
  return { ok: true, state: { status: "occupied", partyId: change.partyId, since: now, heldFor: null } };
}

// Joins definitions with state, and marks available tables held for a party still in line.
export function tableViews(tables: TableDef[], states: TableStates, parties: Party[], now: number): TableView[] {
  const active = new Map(activeInOrder(parties).map((p) => [p.id, p]));
  return tables.map((t) => {
    const state = states[t.id] ?? { status: "available" as const, partyId: null, since: new Date(now).toISOString() };
    const holder = state.status === "available" && state.heldFor ? active.get(state.heldFor) : undefined;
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
