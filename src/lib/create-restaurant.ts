// SERVER ONLY: opens a new restaurant from the /start form. Picks a free slug from the name,
// makes three PINs (returned once, stored only as hashes) and limits new restaurants per IP.

import { randomBytes } from "node:crypto";
import { clientIp } from "./access";
import { hashPins, makePins } from "./restaurant-pins";
import { createRestaurant, MAX_SLUG_LENGTH } from "./restaurant-store";
import { buildMenu, buildTables, slugWords, type RestaurantInput } from "./restaurant-input";
import { DEMO_SLUG } from "./restaurants";
import type { Role } from "./roles";
import { increment, decrement, storeKey } from "./store";

export const MAX_NEW_PER_IP = 10;
// From everyone together, so many addresses can't fill the database.
export const MAX_NEW_A_DAY = 1000;
export const NEW_WINDOW_SECONDS = 24 * 60 * 60;
const SLUG_TRIES = 6;
const RESERVED = new Set([DEMO_SLUG, "start"]);

export type CreateResult =
  | { ok: true; slug: string; name: string; pins: Record<Role, string> }
  | { ok: false; reason: "too_many" | "too_many_today" | "no_slug" };

const suffix = () => randomBytes(3).toString("hex").slice(0, 4);

// "Rosa's Tacos" → "rosa-s-tacos", then "rosa-s-tacos-3f9a" if that's taken.
export function slugCandidate(name: string, attempt: number): string {
  const base = slugWords(name).slice(0, MAX_SLUG_LENGTH - 5).replace(/-+$/, "") || "restaurant";
  return attempt === 0 && !RESERVED.has(base) ? base : `${base}-${suffix()}`;
}

export async function openRestaurant(request: Request, input: RestaurantInput): Promise<CreateResult> {
  const limitKey = storeKey("created", clientIp(request));
  // Counted first so many requests sent at once can't all pass; given back if nothing was saved.
  if ((await increment(limitKey, NEW_WINDOW_SECONDS)) > MAX_NEW_PER_IP) return { ok: false, reason: "too_many" };
  const totalKey = storeKey("created-all");
  if ((await increment(totalKey, NEW_WINDOW_SECONDS)) > MAX_NEW_A_DAY) return { ok: false, reason: "too_many_today" };

  try {
    const pins = makePins();
    const hashes = await hashPins(pins);
    const record = {
      name: input.name,
      avgCheckPerPerson: input.avgCheckPerPerson,
      timeZone: input.timeZone,
      tables: buildTables(input.tables),
      menu: buildMenu(input.menu),
      createdAt: new Date().toISOString(),
      pins: hashes,
    };

    for (let attempt = 0; attempt < SLUG_TRIES; attempt++) {
      const slug = slugCandidate(input.name, attempt);
      if (await createRestaurant({ ...record, slug })) {
        return { ok: true, slug, name: input.name, pins };
      }
    }
  } catch (error) {
    await Promise.all([limitKey, totalKey].map(decrement)); // nothing was opened: give the counts back
    throw error;
  }
  await Promise.all([limitKey, totalKey].map(decrement));
  return { ok: false, reason: "no_slug" };
}
