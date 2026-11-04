// Honest "food ready" times for pre-orders. The kitchen fires a pre-order when the party
// is notified. ETA = longest prepMinutes in the order + 1 minute for every other order
// already fired in the last 20 minutes that isn't ready yet (capped at +8). Pure.

import type { Party, PreorderItem } from "./party";
import type { MenuItem } from "./restaurants";

export const KITCHEN_WINDOW_MINUTES = 20;
export const MAX_QUEUE_DELAY_MINUTES = 8;

const MINUTE = 60_000;
const ms = (iso: string) => new Date(iso).getTime();

// Longest prep time in the order; null for an empty order (or only unknown items).
export function cookMinutes(items: PreorderItem[], menu: MenuItem[]): number | null {
  const byId = new Map(menu.map((m) => [m.id, m]));
  const times = items.flatMap((i) => {
    const item = byId.get(i.itemId);
    return item ? [item.prepMinutes] : [];
  });
  return times.length === 0 ? null : Math.max(...times);
}

// Other orders the kitchen is still working on: fired (party notified) in the last
// 20 minutes and not ready yet.
export function ordersInKitchen(parties: Party[], now: number, exceptPartyId?: string): number {
  return parties.filter(
    (p) =>
      p.id !== exceptPartyId &&
      p.foodReadyAt &&
      ms(p.foodReadyAt) > now &&
      p.notifiedAt &&
      ms(p.notifiedAt) >= now - KITCHEN_WINDOW_MINUTES * MINUTE,
  ).length;
}

// Minutes until this order would be ready if the kitchen fired it right now; null if
// there's nothing to cook.
export function foodEtaMinutes(
  items: PreorderItem[],
  menu: MenuItem[],
  parties: Party[],
  now: number,
  partyId?: string,
): number | null {
  const cook = cookMinutes(items, menu);
  if (cook === null) return null;
  return cook + Math.min(ordersInKitchen(parties, now, partyId), MAX_QUEUE_DELAY_MINUTES);
}

// The foodReadyAt to store when the party is notified (and the kitchen fires the order).
export function fireOrder(
  items: PreorderItem[],
  menu: MenuItem[],
  parties: Party[],
  now: number,
  partyId?: string,
): string | null {
  const eta = foodEtaMinutes(items, menu, parties, now, partyId);
  return eta === null ? null : new Date(now + eta * MINUTE).toISOString();
}

// Whole minutes left (rounded up, never negative): "ready in about 3 min".
export function minutesUntil(iso: string, now: number): number {
  return Math.max(0, Math.ceil((ms(iso) - now) / MINUTE));
}
