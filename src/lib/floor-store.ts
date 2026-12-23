// SERVER ONLY: each restaurant's room map, one JSON value per restaurant (see floor.ts).

import { resolvePlaces, samePlaces, type FloorLayout, type Places } from "./floor";
import type { Restaurant } from "./restaurants";
import { readJson, replaceJson, storeKey } from "./store";

const layoutKey = (slug: string) => storeKey("layout", slug);
const NEVER_SAVED: FloorLayout = { version: 0, places: {} };

// The room with a place for every current table (the default layout until someone saves one).
export async function getLayout(restaurant: Restaurant): Promise<FloorLayout> {
  const { version, places } = (await readJson<FloorLayout>(layoutKey(restaurant.slug))) ?? NEVER_SAVED;
  return { version, places: resolvePlaces(restaurant.tables, places) };
}

// Saves only if the room is still the version this host started from. null = someone else saved first.
export async function saveLayout(slug: string, baseVersion: number, places: Places): Promise<FloorLayout | null> {
  const current = await readJson<FloorLayout>(layoutKey(slug));
  if ((current?.version ?? 0) !== baseVersion) {
    // The same room is already saved: most likely this host's own save, whose reply got lost.
    return current && samePlaces(Object.keys(places).map((id) => ({ id })), current.places, places) ? current : null;
  }
  const next = { version: baseVersion + 1, places };
  return (await replaceJson(layoutKey(slug), current, next)) ? next : null;
}

// "Reset demo": back to the default layout. The version still goes up, so a host who was editing
// during the reset is told about it. Best effort: losing a race here only leaves a moved table.
export async function resetLayout(slug: string): Promise<void> {
  const current = await readJson<FloorLayout>(layoutKey(slug));
  if (current) await replaceJson(layoutKey(slug), current, { version: current.version + 1, places: {} });
}
