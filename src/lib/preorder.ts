// Pre-order rules and totals, shared by the server (validation, totals) and the
// browser (running total while the guest picks). Prices always come from the menu,
// never from the client.

import { isActive, type Party, type PreorderItem } from "./party";
import type { MenuItem } from "./restaurants";

export const MAX_ITEM_QTY = 10;
export const MAX_LINE_ITEMS = 20;

export type PreorderLine = { itemId: string; name: string; qty: number; lineTotal: number };
export type PreorderSummary = { lines: PreorderLine[]; total: number };

export type PreorderValidation = { ok: true; items: PreorderItem[] } | { ok: false; error: string };

// Checks a guest's order: a list of { itemId, qty } with known items, qty 1–10,
// each item listed once, at most 20 lines. An empty list clears the order.
export function validatePreorder(input: unknown, menu: MenuItem[]): PreorderValidation {
  if (!Array.isArray(input)) {
    return { ok: false, error: "Please send your order as a list of items." };
  }
  if (input.length > MAX_LINE_ITEMS) {
    return { ok: false, error: `An order can have at most ${MAX_LINE_ITEMS} different items.` };
  }

  const known = new Set(menu.map((m) => m.id));
  const seen = new Set<string>();
  const items: PreorderItem[] = [];

  for (const line of input) {
    const itemId = (line as { itemId?: unknown } | null)?.itemId;
    const qty = (line as { qty?: unknown } | null)?.qty;
    if (typeof itemId !== "string" || !known.has(itemId)) {
      return { ok: false, error: "Sorry, one of those items isn't on the menu." };
    }
    if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > MAX_ITEM_QTY) {
      return { ok: false, error: `Each item's quantity must be between 1 and ${MAX_ITEM_QTY}.` };
    }
    if (seen.has(itemId)) {
      return { ok: false, error: "Each menu item can only be listed once." };
    }
    seen.add(itemId);
    items.push({ itemId, qty });
  }
  return { ok: true, items };
}

// Whole cents, so totals like $4.50 + $3.75 never pick up floating-point noise.
const toCents = (dollars: number) => Math.round(dollars * 100);

// Line-by-line order with menu names and prices. Items no longer on the menu are skipped.
export function describePreorder(items: PreorderItem[], menu: MenuItem[]): PreorderSummary {
  const byId = new Map(menu.map((m) => [m.id, m]));
  let totalCents = 0;
  const lines: PreorderLine[] = [];
  // `?? []` guards against a malformed stored record so it can't take the queue down.
  for (const { itemId, qty } of items ?? []) {
    const item = byId.get(itemId);
    if (!item) continue;
    const lineCents = toCents(item.price) * qty;
    totalCents += lineCents;
    lines.push({ itemId, name: item.name, qty, lineTotal: lineCents / 100 });
  }
  return { lines, total: totalCents / 100 };
}

export function preorderTotal(items: PreorderItem[], menu: MenuItem[]): number {
  return describePreorder(items, menu).total;
}

// Pre-order money that reaches (or will reach) a table: parties seated or still in line.
// Walkaways' and removed parties' orders are never served, so they don't count.
export function servedPreorderRevenue(parties: Party[], menu: MenuItem[]): number {
  const cents = parties
    .filter((p) => p.status === "seated" || isActive(p))
    .reduce((sum, p) => sum + toCents(preorderTotal(p.preorder, menu)), 0);
  return cents / 100;
}

// Host toast when a party's pre-order arrives, changes, or is cancelled (empty order).
export function preorderToastText(partyName: string, order: PreorderSummary, changed: boolean): string {
  if (order.lines.length === 0) return `${partyName} removed their pre-order`;
  return `${changed ? "Updated" : "New"} pre-order from ${partyName} — ${formatPrice(order.total)}`;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// "$14.50"
export function formatPrice(dollars: number): string {
  return usd.format(dollars);
}
