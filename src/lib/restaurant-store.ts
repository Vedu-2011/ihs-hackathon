// SERVER ONLY: restaurants made at /start live in the store (Redis, or memory locally).
// The demo (White Crab) is never stored: it stays the hard-coded object in restaurants.ts.

import { DEMO_RESTAURANT, DEMO_SLUG, type Restaurant } from "./restaurants";
import type { Role } from "./roles";
import { readJson, replaceJson, storeKey } from "./store";

// What the store keeps: the restaurant plus one salted PIN hash per role (see restaurant-pins.ts).
// Never sent to the browser; use publicRestaurant() first.
export type StoredRestaurant = Restaurant & {
  createdAt: string;
  pins: Record<Role, string>;
};

// Lowercase letters, digits and single dashes. Anything else can't be a restaurant (and never
// reaches the store as part of a key).
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SLUG_LENGTH = 40;

export const isValidSlug = (slug: string) => slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug);

const restaurantKey = (slug: string) => storeKey("restaurant", slug);

// The stored record (with PIN hashes), or null for the demo, an unknown slug or a bad one.
export async function getStoredRestaurant(slug: string): Promise<StoredRestaurant | null> {
  if (slug === DEMO_SLUG || !isValidSlug(slug)) return null;
  return readJson<StoredRestaurant>(restaurantKey(slug));
}

export function publicRestaurant(stored: StoredRestaurant): Restaurant {
  const { slug, name, avgCheckPerPerson, menu, timeZone, tables } = stored;
  return { slug, name, avgCheckPerPerson, menu, timeZone, tables };
}

// The restaurant every screen and route uses, or null if there's none at this slug.
export async function getRestaurant(slug: string): Promise<Restaurant | null> {
  if (slug === DEMO_SLUG) return DEMO_RESTAURANT;
  const stored = await getStoredRestaurant(slug);
  return stored ? publicRestaurant(stored) : null;
}

// Saves a new restaurant only if its slug is still free. false = taken (pick another slug).
export async function createRestaurant(record: StoredRestaurant): Promise<boolean> {
  if (record.slug === DEMO_SLUG || !isValidSlug(record.slug)) return false;
  return replaceJson(restaurantKey(record.slug), null, record);
}

const UPDATE_ATTEMPTS = 3;

export type RestaurantUpdate<E extends string> =
  | { ok: true; restaurant: StoredRestaurant }
  | { ok: false; reason: "not_found" | "busy" | E };

// Read → change → compare-and-set, retried if someone else saved in between (two owner tabs).
// `change` returns the new record, or a reason string to refuse the change.
export async function updateRestaurant<E extends string>(
  slug: string,
  change: (current: StoredRestaurant) => StoredRestaurant | E,
): Promise<RestaurantUpdate<E>> {
  for (let attempt = 0; attempt < UPDATE_ATTEMPTS; attempt++) {
    const current = await getStoredRestaurant(slug);
    if (!current) return { ok: false, reason: "not_found" };
    const next = change(current);
    if (typeof next === "string") return { ok: false, reason: next };
    if (await replaceJson(restaurantKey(slug), current, next)) return { ok: true, restaurant: next };
  }
  return { ok: false, reason: "busy" };
}
