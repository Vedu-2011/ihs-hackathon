// Party types and helpers shared by the server (store, API) and the browser (pages).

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
  // Set when wait estimates arrive (Phase 2); null until then.
  quotedMinutes: number | null;
  preorder: PreorderItem[];
};

// A party plus its 1-based place in line (null once seated or left).
export type PartyWithPosition = Party & { position: number | null };

export const NAME_MAX_LENGTH = 30;
export const MIN_PARTY_SIZE = 1;
export const MAX_PARTY_SIZE = 8;

export function isActive(party: Party): boolean {
  return party.status === "waiting" || party.status === "notified";
}

// Returns an error message a guest can read, or null if the input is fine.
export function validateJoin(name: unknown, size: unknown): string | null {
  if (typeof name !== "string" || name.trim().length === 0) {
    return "Please enter a name for your party.";
  }
  if (name.trim().length > NAME_MAX_LENGTH) {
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

// "just now", "1 min", "12 min", "1 hr 5 min"
export function formatWaited(sinceIso: string, now: number): string {
  const minutes = Math.floor((now - new Date(sinceIso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}
