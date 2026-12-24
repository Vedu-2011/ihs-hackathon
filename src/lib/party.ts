// Party types and helpers shared by the server (store, API) and the browser (pages).

import { cleanLine } from "./clean-text";

export type PartyStatus = "waiting" | "notified" | "seated" | "left";

export type LeftReason = "self" | "no_show" | "removed";

export type PreorderItem = {
  itemId: string;
  qty: number;
};

export type Party = {
  id: string;
  restaurantSlug: string;
  name: string;
  size: number;
  status: PartyStatus;
  leftReason: LeftReason | null;
  joinedAt: string;
  notifiedAt: string | null;
  seatedAt: string | null;
  leftAt: string | null;
  // Estimate shown at join time (midpoint of the range), used later to measure accuracy.
  // null for parties created before estimates existed.
  quotedMinutes: number | null;
  // The range itself, as the guest was told it. Missing on parties from before Dec 24, 2026 and on the
  // demo's made-up and one-tap guests: those are never marked as waiting longer than they were told.
  quotedRange?: { low: number; high: number; tableFree?: true; at: string };
  preorder: PreorderItem[];
  // When the guest last sent or changed their pre-order; null if they never ordered.
  // Missing on parties created before pre-orders existed.
  preorderUpdatedAt?: string | null;
  // Table the host notified this party for ("T5"); null/missing = no table (manual flow).
  tableId?: string | null;
  // When the kitchen expects this party's pre-order to be ready. Set when the party is
  // notified (the kitchen fires pre-orders at Notify); null/missing = nothing fired.
  foodReadyAt?: string | null;
  // Added by the host at the stand (no phone, so no status page). Missing = joined by phone.
  walkIn?: boolean;
  // Made by the one-tap sample line on the home page (demo only), so it can be tidied away later.
  sample?: boolean;
  // A made-up guest nobody typed in (demo only). Reset demo removes these at once.
  madeUp?: boolean;
};

export const NAME_MAX_LENGTH = 30;
// The longest name in stored units, so an endless one is refused before anything is counted. Room for
// 30 thumbs-up with a skin tone (4 units each). The forms stop typing here.
export const NAME_MAX_UNITS = NAME_MAX_LENGTH * 4;
export const MIN_PARTY_SIZE = 1;
export const MAX_PARTY_SIZE = 8;

export function isActive(party: Party): boolean {
  return party.status === "waiting" || party.status === "notified";
}

// What one character may hold for free. Anything past this counts as more characters, so nobody can
// hide a very wide or very tall name inside "one" character and break the host's screen.
const FREE_ACCENTS = 4;
const FREE_EMOJI_PARTS = 8; // a family of four, each with a skin tone
// Missing in a few older browsers (Firefox before 125): there the server does the counting.
const splitter = Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

// Counts close to what a person sees: an emoji, or a letter with its accents, is one character.
function nameTooLong(name: string): boolean {
  if (name.length > NAME_MAX_UNITS) return true;
  if (!splitter) return false;
  let count = 0;
  for (const { segment } of splitter.segment(name)) {
    const accents = segment.match(/\p{M}/gu)?.length ?? 0;
    // NFC puts a letter typed in pieces (Korean, on some keyboards) back together. Joiners and the
    // two halves of a flag are not parts of their own.
    const parts = segment.normalize("NFC").match(/[^\p{M}\p{RI}\u200c\u200d]/gu)?.length ?? 0;
    const freeParts = /\p{Extended_Pictographic}/u.test(segment) ? FREE_EMOJI_PARTS : 1;
    count += 1 + Math.max(0, parts - freeParts) + Math.max(0, accents - FREE_ACCENTS);
  }
  return count > NAME_MAX_LENGTH;
}

// Returns an error message a guest can read, or null if the input is fine.
export function validateJoin(name: unknown, size: unknown): string | null {
  const cleaned = typeof name === "string" ? cleanLine(name) : "";
  if (!cleaned) {
    return "Please enter a name for your party.";
  }
  if (nameTooLong(cleaned)) {
    return `Please keep the name to ${NAME_MAX_LENGTH} characters or fewer.`;
  }
  if (
    typeof size !== "number" ||
    !Number.isInteger(size) ||
    size < MIN_PARTY_SIZE ||
    size > MAX_PARTY_SIZE
  ) {
    return `Party size must be between ${MIN_PARTY_SIZE} and ${MAX_PARTY_SIZE}.`;
  }
  return null;
}

// "just now", "1 min", "12 min", "1 hr 5 min" — time since `sinceIso`.
export function formatWaited(sinceIso: string, now: number): string {
  const minutes = Math.floor((now - new Date(sinceIso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

// "just now", "3 min ago"
export function formatAgo(sinceIso: string, now: number): string {
  const waited = formatWaited(sinceIso, now);
  return waited === "just now" ? waited : `${waited} ago`;
}
