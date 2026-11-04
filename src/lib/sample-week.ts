// A realistic, FROZEN sample week of parties for Owner Insights. Computed in memory at
// request time and never written to Redis. The parties always come from the same anchor
// week (the 7 days before SAMPLE_ANCHOR), so the Insights headline never changes; they are
// placed onto the 7 days before "now" (same weekday → same day's parties) so charts look current.

import type { Party, PreorderItem } from "./party";
import type { MenuItem, Restaurant } from "./restaurants";
import { zonedParts, zonedTimeToUtc } from "./zoned-time";

export const SAMPLE_DAYS = 7;

// The day (restaurant time) whose sample week the live site showed for the pitch:
// "Last 7 days: 20 walkaways ≈ $2,240 lost revenue". Every later day reuses that week.
export const SAMPLE_ANCHOR = { year: 2026, month: 11, day: 4 };
const MINUTE = 60_000;

// Expected arrivals per hour, by weekday (0 = Mon … 6 = Sun) and opening hour.
// Weekday lunch + dinner, quiet afternoons; weekend brunch; Fri/Sat dinner rush.
const WEEKDAY: Record<number, number> = { 11: 2, 12: 2.5, 13: 2, 14: 0.8, 15: 0.6, 16: 1, 17: 2.5, 18: 4.5, 19: 5, 20: 3, 21: 1.5 };
const FRIDAY: Record<number, number> = { 11: 2.5, 12: 3, 13: 2, 14: 1, 15: 1, 16: 1.5, 17: 4, 18: 7.5, 19: 8, 20: 6, 21: 3 };
const SATURDAY: Record<number, number> = { 9: 2.5, 10: 4, 11: 4.5, 12: 4, 13: 3, 14: 1.5, 15: 1.2, 16: 2, 17: 4.5, 18: 8, 19: 8.5, 20: 6.5, 21: 3.5 };
const SUNDAY: Record<number, number> = { 9: 3, 10: 4.5, 11: 5, 12: 4, 13: 3, 14: 1.5, 15: 1, 16: 1.5, 17: 3.5, 18: 5, 19: 4.5, 20: 2.5, 21: 1 };
const ARRIVALS_BY_WEEKDAY = [WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, FRIDAY, SATURDAY, SUNDAY];

// Party sizes 1–8, weighted toward 2s and 4s.
const SIZE_WEIGHTS = [8, 40, 15, 22, 6, 6, 2, 1];
const PREORDER_RATE = 0.35;
const NO_SHOW_SHARE = 0.3;

// mulberry32: tiny seeded PRNG. Same seed → same sequence, every time.
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// FNV-1a hash, turns "demo:2026-10-31" into a seed.
function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

type Rng = () => number;

function poisson(rng: Rng, mean: number): number {
  const limit = Math.exp(-mean);
  let k = 0;
  let p = rng();
  while (p > limit) {
    k++;
    p *= rng();
  }
  return k;
}

// Normal distribution (Box–Muller).
function normal(rng: Rng, mean: number, sd: number): number {
  const u = 1 - rng();
  const v = rng();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function pickWeighted(rng: Rng, weights: number[]): number {
  let r = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

function samplePreorder(rng: Rng, menu: MenuItem[], size: number): PreorderItem[] {
  const lines = 1 + Math.floor(rng() * 3);
  const pool = [...menu];
  const items: PreorderItem[] = [];
  for (let i = 0; i < lines && pool.length > 0; i++) {
    const [item] = pool.splice(Math.floor(rng() * pool.length), 1);
    const maxQty = item.group === "Drinks" ? Math.min(size, 4) : 2;
    items.push({ itemId: item.id, qty: 1 + Math.floor(rng() * maxQty) });
  }
  return items;
}

const iso = (ms: number) => new Date(ms).toISOString();

type LocalDate = { year: number; month: number; day: number; weekday: number };

// Normalizes "day 0 / day -3" style dates into a real calendar date (restaurant time).
function localDate(timeZone: string, year: number, month: number, day: number): LocalDate {
  const p = zonedParts(zonedTimeToUtc(year, month, day, 12, 0, timeZone), timeZone);
  return { year: p.year, month: p.month, day: p.day, weekday: p.weekday };
}

// One day of parties: random choices seeded by `seed` (an anchor-week date), timestamps on
// `place` (a recent date with the same weekday).
function sampleDay(restaurant: Restaurant, seed: LocalDate, place: LocalDate): Party[] {
  const { timeZone } = restaurant;
  const dateKey = `${seed.year}-${String(seed.month).padStart(2, "0")}-${String(seed.day).padStart(2, "0")}`;
  const rng = seededRandom(hashSeed(`${restaurant.slug}:${dateKey}`));
  const arrivals = ARRIVALS_BY_WEEKDAY[seed.weekday];

  const parties: Party[] = [];
  for (const [hourText, busyness] of Object.entries(arrivals)) {
    const hour = Number(hourText);
    const count = poisson(rng, busyness);
    for (let i = 0; i < count; i++) {
      const joined = zonedTimeToUtc(place.year, place.month, place.day, hour, Math.floor(rng() * 60), timeZone);
      const size = pickWeighted(rng, SIZE_WEIGHTS) + 1;
      // Busier hour → longer wait (≈ 6 min when quiet, ≈ 30 min in the Saturday rush).
      const meanWait = 3 + 3.4 * busyness;
      const actualWait = Math.max(1, Math.round(normal(rng, meanWait, meanWait * 0.25)));
      const quoted = Math.max(1, Math.round(normal(rng, actualWait, 3.5)));
      // Long waits make people leave: ≈ 5% when quiet, ≈ 14% in a rush.
      const walksAway = rng() < 0.035 + 0.013 * busyness;

      const party: Party = {
        id: `sample-${dateKey}-${parties.length + 1}`,
        restaurantSlug: restaurant.slug,
        name: `Sample party ${parties.length + 1}`,
        size,
        status: "seated",
        leftReason: null,
        joinedAt: iso(joined),
        notifiedAt: null,
        seatedAt: null,
        leftAt: null,
        quotedMinutes: quoted,
        preorder: [],
        preorderUpdatedAt: null,
      };

      if (walksAway && rng() < NO_SHOW_SHARE) {
        // Notified when their table was ready, never came back.
        const notified = joined + actualWait * MINUTE;
        Object.assign(party, {
          status: "left",
          leftReason: "no_show",
          notifiedAt: iso(notified),
          leftAt: iso(notified + (10 + Math.floor(rng() * 6)) * MINUTE),
        });
      } else if (walksAway) {
        // Gave up partway through the wait.
        Object.assign(party, {
          status: "left",
          leftReason: "self",
          leftAt: iso(joined + Math.max(1, Math.round(actualWait * (0.3 + rng() * 0.6))) * MINUTE),
        });
      } else {
        const seated = joined + actualWait * MINUTE;
        party.notifiedAt = iso(seated - Math.min(actualWait, 2 + Math.floor(rng() * 3)) * MINUTE);
        party.seatedAt = iso(seated);
        if (rng() < PREORDER_RATE) {
          party.preorder = samplePreorder(rng, restaurant.menu, size);
          party.preorderUpdatedAt = iso(joined + Math.min(actualWait - 1, 3) * MINUTE);
        }
      }
      parties.push(party);
    }
  }
  return parties;
}

// The SAMPLE_DAYS full days before today (restaurant time), oldest first. Any 7 days in a
// row hold each weekday once, so every day maps to exactly one anchor-week day and the
// totals, heatmap and wait-by-hour chart are identical whatever "today" is.
export function sampleWeek(restaurant: Restaurant, now: number): Party[] {
  const { timeZone } = restaurant;
  const today = zonedParts(now, timeZone);
  const anchorWeek = Array.from({ length: SAMPLE_DAYS }, (_, i) =>
    localDate(timeZone, SAMPLE_ANCHOR.year, SAMPLE_ANCHOR.month, SAMPLE_ANCHOR.day - SAMPLE_DAYS + i),
  );
  const parties: Party[] = [];
  for (let daysAgo = SAMPLE_DAYS; daysAgo >= 1; daysAgo--) {
    const place = localDate(timeZone, today.year, today.month, today.day - daysAgo);
    const seed = anchorWeek.find((d) => d.weekday === place.weekday)!;
    parties.push(...sampleDay(restaurant, seed, place));
  }
  return parties;
}
