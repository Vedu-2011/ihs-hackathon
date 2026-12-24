// Checks what an owner types in /start or settings (name, spend, tables, menu, time zone).
// Pure and browser-safe, so the wizard and the server use the same limits and messages.

import { cleanLine } from "./clean-text";
import { MENU_GROUPS, type MenuGroup, type MenuItem, type TableDef } from "./restaurants";

export const LIMITS = {
  nameMax: 60,
  spendMin: 1,
  spendMax: 500,
  seatSizes: [2, 4, 6, 8] as const,
  tablesPerSizeMax: 30,
  tablesTotalMax: 60,
  menuMax: 20,
  itemNameMax: 40,
  itemDescriptionMax: 80,
  priceMin: 0.5,
  priceMax: 200,
};

// Kitchen time used for a new item (the demo's drinks take 2–4 min, starters 8–14).
const PREP_MINUTES: Record<MenuGroup, number> = { Drinks: 3, Starters: 10 };

export type TableCount = { seats: number; count: number };
// `id` comes back from owner settings so an edited (even renamed) item keeps its id and orders.
export type MenuDraft = { id?: string; name: string; price: number; group: MenuGroup; description?: string };

export type RestaurantInput = {
  name: string;
  avgCheckPerPerson: number;
  timeZone: string;
  tables: TableCount[];
  menu: MenuDraft[];
};

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const cleanText = (v: unknown, max: number) => (typeof v === "string" ? cleanLine(v).slice(0, max) : "");

export function checkName(value: unknown): Checked<string> {
  const name = cleanText(value, LIMITS.nameMax + 1);
  if (!name) return { ok: false, error: "Please enter your restaurant's name." };
  if (name.length > LIMITS.nameMax) return { ok: false, error: `Keep the name under ${LIMITS.nameMax} characters.` };
  return { ok: true, value: name };
}

// The amount in the "Spend per guest" box: "$42.50", "42,50" and "1,000" are all read the way they're
// written. Anything else (-30, abc) stays wrong, so checkSpend turns it away instead of guessing.
export function typedSpend(text: string): number {
  const plain = text.replace(/[$\s]/g, "").replace(/[\u2212\u2013\u2014]/g, "-");
  const amount = /^-?\d+,\d{1,2}$/.test(plain) ? plain.replace(",", ".") : plain.replace(/,/g, "");
  return amount === "" ? NaN : Number(amount);
}

export function checkSpend(value: unknown): Checked<number> {
  const spend = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(spend) || spend < LIMITS.spendMin || spend > LIMITS.spendMax) {
    return { ok: false, error: `Average spend per guest should be between $${LIMITS.spendMin} and $${LIMITS.spendMax}.` };
  }
  return { ok: true, value: Math.round(spend * 100) / 100 };
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value.length > 0 && value.length < 64;
  } catch {
    return false;
  }
}

export function checkTimeZone(value: unknown): Checked<string> {
  const zone = typeof value === "string" ? value.trim() : "";
  return isTimeZone(zone) ? { ok: true, value: zone } : { ok: false, error: "Please pick your time zone." };
}

export function checkTables(value: unknown): Checked<TableCount[]> {
  if (!Array.isArray(value)) return { ok: false, error: "Please add at least one table." };
  const counts = new Map<number, number>();
  for (const row of value) {
    if (!isRecord(row)) return { ok: false, error: "Something's off with the tables. Please check them." };
    const seats = Number(row.seats);
    const count = Number(row.count);
    if (!(LIMITS.seatSizes as readonly number[]).includes(seats)) {
      return { ok: false, error: "Tables can seat 2, 4, 6 or 8." };
    }
    const merged = (counts.get(seats) ?? 0) + count;
    if (!Number.isInteger(count) || count < 0 || merged > LIMITS.tablesPerSizeMax) {
      return { ok: false, error: `Up to ${LIMITS.tablesPerSizeMax} tables of each size.` };
    }
    counts.set(seats, merged);
  }
  const tables = [...counts].filter(([, c]) => c > 0).sort(([a], [b]) => a - b).map(([seats, count]) => ({ seats, count }));
  const total = tables.reduce((sum, t) => sum + t.count, 0);
  if (total === 0) return { ok: false, error: "Please add at least one table." };
  if (total > LIMITS.tablesTotalMax) return { ok: false, error: `Up to ${LIMITS.tablesTotalMax} tables in all.` };
  return { ok: true, value: tables };
}

export function checkMenu(value: unknown): Checked<MenuDraft[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return { ok: false, error: "Something's off with the menu. Please check it." };
  if (value.length > LIMITS.menuMax) return { ok: false, error: `Up to ${LIMITS.menuMax} menu items.` };
  const menu: MenuDraft[] = [];
  for (const row of value) {
    if (!isRecord(row)) return { ok: false, error: "Something's off with the menu. Please check it." };
    const name = cleanText(row.name, LIMITS.itemNameMax + 1);
    if (!name) continue; // an empty row in the form is simply skipped
    if (name.length > LIMITS.itemNameMax) return { ok: false, error: `Keep item names under ${LIMITS.itemNameMax} characters.` };
    const price = Number(row.price);
    if (!Number.isFinite(price) || price < LIMITS.priceMin || price > LIMITS.priceMax) {
      return { ok: false, error: `"${name}" needs a price between $${LIMITS.priceMin.toFixed(2)} and $${LIMITS.priceMax}.` };
    }
    const group = MENU_GROUPS.includes(row.group as MenuGroup) ? (row.group as MenuGroup) : "Drinks";
    const description = cleanText(row.description, LIMITS.itemDescriptionMax);
    const id = typeof row.id === "string" && /^[a-z0-9-]{1,40}$/.test(row.id) ? row.id : undefined;
    menu.push({ ...(id ? { id } : {}), name, price: Math.round(price * 100) / 100, group, ...(description ? { description } : {}) });
  }
  return { ok: true, value: menu };
}

// Every field at once; the first problem wins.
export function checkRestaurantInput(body: unknown): Checked<RestaurantInput> {
  if (!isRecord(body)) return { ok: false, error: "Something's off with that form. Please try again." };
  const name = checkName(body.name);
  if (!name.ok) return name;
  const spend = checkSpend(body.avgCheckPerPerson);
  if (!spend.ok) return spend;
  const zone = checkTimeZone(body.timeZone);
  if (!zone.ok) return zone;
  const tables = checkTables(body.tables);
  if (!tables.ok) return tables;
  const menu = checkMenu(body.menu);
  if (!menu.ok) return menu;
  return {
    ok: true,
    value: { name: name.value, avgCheckPerPerson: spend.value, timeZone: zone.value, tables: tables.value, menu: menu.value },
  };
}

// "4 two-tops, 2 four-tops" → T1–T4 seat 2, T5–T6 seat 4 (smallest first, like the demo).
export function buildTables(counts: TableCount[]): TableDef[] {
  const seats = counts.flatMap(({ seats, count }) => Array.from({ length: count }, () => seats));
  return seats.map((s, i) => ({ id: `T${i + 1}`, number: i + 1, seats: s }));
}

export function tableCounts(tables: TableDef[]): TableCount[] {
  return LIMITS.seatSizes
    .map((seats) => ({ seats, count: tables.filter((t) => t.seats === seats).length }))
    .filter((t) => t.count > 0);
}

export function slugWords(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Stable, unique ids for menu items (orders keep the id, so an edit doesn't break them).
export function buildMenu(drafts: MenuDraft[], existing: MenuItem[] = []): MenuItem[] {
  const existingIds = new Set(existing.map((item) => item.id));
  // First pass: rows that name their saved item by id keep it (a rename keeps its orders).
  const claimed = new Set<string>();
  const byId = drafts.map((draft) => {
    if (draft.id === undefined || !existingIds.has(draft.id) || claimed.has(draft.id)) return undefined;
    claimed.add(draft.id);
    return draft.id;
  });
  // Second pass: everything else matches by name, or gets a fresh id from its name.
  const used = new Set(claimed);
  return drafts.map((draft, index) => {
    let id = byId[index] ?? existing.find((item) => slugWords(item.name) === slugWords(draft.name) && !used.has(item.id))?.id;
    if (id === undefined) {
      const base = slugWords(draft.name).slice(0, 30) || "item";
      id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    }
    used.add(id);
    return {
      id,
      name: draft.name,
      description: draft.description ?? "",
      price: draft.price,
      group: draft.group,
      prepMinutes: PREP_MINUTES[draft.group],
    };
  });
}

export type Resized = { ok: true; tables: TableDef[] } | { ok: false; error: string };

// Owner settings: change how many tables of each size there are WITHOUT renumbering the
// others (a seated party's table keeps its number). Adds get the next free numbers; removals
// take the highest-numbered tables of that size that nobody is sitting at or held for.
// `usedIds` = every id that still has saved table state (a removed table can keep one), so a new
// table never takes over an old one's state.
export function resizeTables(
  existing: TableDef[],
  counts: TableCount[],
  busyIds: ReadonlySet<string>,
  usedIds: Iterable<string> = [],
): Resized {
  const want = new Map(counts.map((c) => [c.seats, c.count]));
  const removed = new Set<string>();
  for (const seats of new Set([...existing.map((t) => t.seats), ...want.keys()])) {
    const ofSize = existing.filter((t) => t.seats === seats);
    const extra = ofSize.length - (want.get(seats) ?? 0);
    if (extra <= 0) continue;
    const free = ofSize.filter((t) => !busyIds.has(t.id)).sort((a, b) => b.number - a.number);
    if (free.length < extra) {
      return { ok: false, error: `A table for ${seats} has guests at it (or is held for a party). Seat or clear it first.` };
    }
    free.slice(0, extra).forEach((t) => removed.add(t.id));
  }
  const kept = existing.filter((t) => !removed.has(t.id));
  const usedNumbers = [...usedIds].map((id) => Number(/^T(\d+)$/.exec(id)?.[1] ?? 0));
  let nextNumber = Math.max(0, ...existing.map((t) => t.number), ...usedNumbers) + 1;
  const added: TableDef[] = [];
  for (const [seats, count] of [...want].sort(([a], [b]) => a - b)) {
    const have = kept.filter((t) => t.seats === seats).length;
    for (let i = have; i < count; i++) {
      added.push({ id: `T${nextNumber}`, number: nextNumber, seats });
      nextNumber++;
    }
  }
  return { ok: true, tables: [...kept, ...added].sort((a, b) => a.number - b.number) };
}
