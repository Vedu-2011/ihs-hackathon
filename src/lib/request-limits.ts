// SERVER ONLY: how often one address, or one guest's page, may ask. Counted in this server's own memory,
// so it costs no database call. Vercel can run several servers at once, each with its own count: this
// slows a loop down, it isn't an exact number. Limits that must be exact (PINs, joins) are in access.ts.

import { clientIp } from "./access";

const MINUTE_MS = 60_000;

// An open guest page asks every 2 seconds (30 a minute), so this is a full waiting room of over 60
// phones on one Wi-Fi. A page that is told to slow down keeps showing what it last knew.
export const MAX_GUEST_REQUESTS_PER_MINUTE = 2000;
// Screens behind a PIN are counted apart, so guests on the same Wi-Fi can't use up the host stand's share.
export const MAX_STAFF_REQUESTS_PER_MINUTE = 2000;
// Changes to one party (food order, alert, leaving) in 15 minutes. Nobody edits an order this often.
export const MAX_CHANGES_PER_PARTY = 60;

type Count = { n: number; endsAt: number };
const counts = new Map<string, Count>();
const MAX_KEYS = 20_000;
let cleanedAt = 0;

function overLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  // Counts that are over are forgotten once a minute: their names hold IP addresses (see /privacy).
  if (Math.abs(now - cleanedAt) >= MINUTE_MS) {
    for (const [old, { endsAt }] of counts) if (endsAt <= now) counts.delete(old);
    cleanedAt = now;
  }
  const count = counts.get(key);
  if (count && count.endsAt > now) return ++count.n > max;
  // Full: forget the oldest rather than grow without end.
  for (const old of counts.keys()) {
    if (counts.size < MAX_KEYS) break;
    counts.delete(old);
  }
  counts.set(key, { n: 1, endsAt: now + windowMs });
  return false;
}

export const countsKept = () => [...counts.keys()];

export const guestTooFast = (request: Request, slug: string) =>
  overLimit(`guest:${slug}:${clientIp(request)}`, MAX_GUEST_REQUESTS_PER_MINUTE, MINUTE_MS);

export const staffTooFast = (request: Request, slug: string) =>
  overLimit(`staff:${slug}:${clientIp(request)}`, MAX_STAFF_REQUESTS_PER_MINUTE, MINUTE_MS);

export const partyTooFast = (slug: string, partyId: string) =>
  overLimit(`party:${slug}:${partyId}`, MAX_CHANGES_PER_PARTY, 15 * MINUTE_MS);
