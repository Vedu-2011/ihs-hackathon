// SERVER ONLY: the home page's one-tap sample line. A visitor joins the demo restaurant's line under
// a made-up name, with a few made-up parties ahead if nobody is waiting. Demo restaurant only.

import { clientIp } from "./access";
import { activeInOrder } from "./line";
import { isActive, type Party } from "./party";
import { validatePreorder } from "./preorder";
import type { Restaurant } from "./restaurants";
import { SAMPLE_GUESTS, type SampleGuest } from "./sample-guests";
import { createParty, getParty, getTableStates, increment, listParties, setPreorder, storeKey, updatePartyStatus } from "./store";
import { quoteFor, waitInfo } from "./wait";

export const MAX_SAMPLE_JOINS = 30;
const JOIN_WINDOW_SECONDS = 60 * 60;
// Nobody at the host stand seats these, so they go away by themselves. Longer than any wait they're quoted.
export const SAMPLE_MAX_AGE_MS = 60 * 60_000;
const SEED_LOCK_SECONDS = 10;
const VISITOR_SIZE = 2;
const VISITOR_NAMES = ["Pearl", "Reef", "Kelp", "Wade", "Brooke", "Shelly", "Gill", "Cliff", "Sailor", "Misty", "Drift", "Tide"];

export type SampleJoin = { ok: true; party: Party; created: boolean } | { ok: false; reason: "too_many" };

// Adds made-up waiting parties, oldest first, each quoted like a real join.
export async function addSampleGuests(restaurant: Restaurant, guests: SampleGuest[], sample = false): Promise<number> {
  const now = Date.now();
  for (const guest of guests) {
    const parties = await listParties(restaurant.slug);
    const states = await getTableStates(restaurant);
    const quote = quoteFor(waitInfo(parties, restaurant.tables, states, now), guest.size);
    const joinedAt = now - guest.minutesAgo * 60_000;
    const party = await createParty(restaurant.slug, guest.name, guest.size, quote.mid, joinedAt, false, sample);
    if (guest.preorder) {
      // Same checks as a guest's own order, so sample data can never hold an invalid order.
      const check = validatePreorder(guest.preorder, restaurant.menu);
      if (check.ok) await setPreorder(restaurant.slug, party.id, check.items);
    }
  }
  return guests.length;
}

function freeName(inLine: Party[]): string {
  const taken = new Set(inLine.map((p) => p.name));
  const free = VISITOR_NAMES.filter((name) => !taken.has(name));
  if (free.length > 0) return free[Math.floor(Math.random() * free.length)];
  let n = 2;
  while (taken.has(`${VISITOR_NAMES[0]} ${n}`)) n++;
  return `${VISITOR_NAMES[0]} ${n}`;
}

// `savedPartyId`: the spot this phone already has. If it's still in line, they get it back.
export async function joinSampleLine(request: Request, restaurant: Restaurant, savedPartyId: string | null): Promise<SampleJoin> {
  const { slug } = restaurant;
  const saved = savedPartyId ? await getParty(slug, savedPartyId) : null;
  if (saved && isActive(saved)) return { ok: true, party: saved, created: false };

  if ((await increment(storeKey("samplejoin", clientIp(request)), JOIN_WINDOW_SECONDS)) > MAX_SAMPLE_JOINS) {
    return { ok: false, reason: "too_many" };
  }

  const tooOld = Date.now() - SAMPLE_MAX_AGE_MS;
  const stale = (await listParties(slug)).filter(
    (p) => p.sample && isActive(p) && new Date(p.joinedAt).getTime() < tooOld,
  );
  // "removed" is the restaurant tidying up: it never counts as a walkaway.
  for (const p of stale) await updatePartyStatus(slug, p.id, { status: "left", leftReason: "removed" });

  // Someone to wait behind. The lock stops two visitors at once from adding them twice.
  if (
    !(await listParties(slug)).some((p) => p.status === "waiting") &&
    (await increment(storeKey("sampleseed", slug), SEED_LOCK_SECONDS)) === 1
  ) {
    await addSampleGuests(restaurant, SAMPLE_GUESTS.slice(0, 3), true);
  }

  const parties = await listParties(slug);
  const inLine = activeInOrder(parties);
  const states = await getTableStates(restaurant);
  const quote = quoteFor(waitInfo(parties, restaurant.tables, states, Date.now()), VISITOR_SIZE);
  const party = await createParty(slug, freeName(inLine), VISITOR_SIZE, quote.mid, Date.now(), false, true);
  return { ok: true, party, created: true };
}
