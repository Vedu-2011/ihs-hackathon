// Party storage. Uses Upstash Redis when credentials are set (needed on Vercel,
// where serverless functions don't share memory); otherwise an in-memory store
// so local dev works with no setup.

import { Redis } from "@upstash/redis";
import { activeInOrder } from "./line";
import { isActive, type LeftReason, type Party } from "./party";

// Keys: one JSON value per party, plus one sorted set per restaurant
// (member = party id, score = join time) that keeps the line in order.
const partyKey = (id: string) => `tt:party:${id}`;
const queueKey = (slug: string) => `tt:queue:${slug}`;

type Backend = {
  getParty(id: string): Promise<Party | null>;
  saveParty(party: Party): Promise<void>;
  addToQueue(slug: string, id: string, joinedAtMs: number): Promise<void>;
  queueIds(slug: string): Promise<string[]>;
  getParties(ids: string[]): Promise<(Party | null)[]>;
  // Removes exactly these parties (records + queue entries), leaving any party that
  // joined in the meantime untouched.
  deleteParties(slug: string, ids: string[]): Promise<void>;
};

function redisBackend(redis: Redis): Backend {
  return {
    getParty: (id) => redis.get<Party>(partyKey(id)),
    saveParty: async (party) => {
      await redis.set(partyKey(party.id), party);
    },
    addToQueue: async (slug, id, joinedAtMs) => {
      await redis.zadd(queueKey(slug), { score: joinedAtMs, member: id });
    },
    queueIds: (slug) => redis.zrange<string[]>(queueKey(slug), 0, -1),
    getParties: (ids) =>
      ids.length === 0 ? Promise.resolve([]) : redis.mget<(Party | null)[]>(...ids.map(partyKey)),
    deleteParties: async (slug, ids) => {
      if (ids.length === 0) return;
      await redis.zrem(queueKey(slug), ...ids);
      await redis.del(...ids.map(partyKey));
    },
  };
}

type MemoryData = { parties: Map<string, Party>; queues: Map<string, string[]> };

function memoryBackend(): Backend {
  // Kept on globalThis so the data survives hot reloads in `next dev`.
  const holder = globalThis as typeof globalThis & { __tableTimeMemory?: MemoryData };
  holder.__tableTimeMemory ??= { parties: new Map(), queues: new Map() };
  const data = holder.__tableTimeMemory;

  return {
    getParty: async (id) => data.parties.get(id) ?? null,
    saveParty: async (party) => {
      data.parties.set(party.id, party);
    },
    // Parties join in time order, so appending keeps the list sorted.
    addToQueue: async (slug, id) => {
      data.queues.set(slug, [...(data.queues.get(slug) ?? []), id]);
    },
    queueIds: async (slug) => data.queues.get(slug) ?? [],
    getParties: async (ids) => ids.map((id) => data.parties.get(id) ?? null),
    deleteParties: async (slug, ids) => {
      const removing = new Set(ids);
      data.queues.set(slug, (data.queues.get(slug) ?? []).filter((id) => !removing.has(id)));
      ids.forEach((id) => data.parties.delete(id));
    },
  };
}

let backend: Backend | null = null;

function getBackend(): Backend {
  if (backend) return backend;

  // Vercel's Upstash integration may set either pair of names.
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

  if (url && token) {
    backend = redisBackend(new Redis({ url, token }));
  } else {
    console.warn(
      "[TableTime] No Redis credentials found (KV_REST_API_* or UPSTASH_REDIS_REST_*). " +
        "Using an in-memory store: data resets on restart and is NOT shared between serverless instances.",
    );
    backend = memoryBackend();
  }
  return backend;
}

const ID_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("");
}

// quotedMinutes = the estimate shown at join time (midpoint of the range).
export async function createParty(
  slug: string,
  name: string,
  size: number,
  quotedMinutes: number,
): Promise<Party> {
  const now = new Date();
  const party: Party = {
    id: newId(),
    restaurantSlug: slug,
    name: name.trim(),
    size,
    status: "waiting",
    leftReason: null,
    joinedAt: now.toISOString(),
    notifiedAt: null,
    seatedAt: null,
    leftAt: null,
    quotedMinutes,
    preorder: [],
  };
  const store = getBackend();
  await store.saveParty(party);
  await store.addToQueue(slug, party.id, now.getTime());
  return party;
}

// Returns null if the party doesn't exist or belongs to another restaurant.
export async function getParty(slug: string, id: string): Promise<Party | null> {
  const party = await getBackend().getParty(id);
  return party && party.restaurantSlug === slug ? party : null;
}

// Every party that ever joined this restaurant's line, oldest first.
export async function listParties(slug: string): Promise<Party[]> {
  const store = getBackend();
  const parties = await store.getParties(await store.queueIds(slug));
  return parties
    .filter((p): p is Party => p !== null)
    .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
}

// 1-based place in line, or null if the party is seated or has left.
export async function positionOf(party: Party): Promise<number | null> {
  if (!isActive(party)) return null;
  const active = activeInOrder(await listParties(party.restaurantSlug));
  const index = active.findIndex((p) => p.id === party.id);
  return index === -1 ? null : index + 1;
}

// Deletes every party for this restaurant (host "Reset demo"). Only the parties read
// here are removed, so a guest who joins during the reset keeps their spot.
export async function resetRestaurant(slug: string): Promise<number> {
  const store = getBackend();
  const ids = await store.queueIds(slug);
  await store.deleteParties(slug, ids);
  return ids.length;
}

export type StatusChange =
  | { status: "notified" }
  | { status: "seated" }
  | { status: "left"; leftReason: LeftReason };

export type UpdateResult =
  | { ok: true; party: Party }
  | { ok: false; reason: "not_found" | "not_in_line" | "wrong_status" };

// Only parties still in line can change status. `onlyFrom` narrows that further
// (e.g. a no-show only makes sense for a party that was notified).
export async function updatePartyStatus(
  slug: string,
  id: string,
  change: StatusChange,
  onlyFrom?: "waiting" | "notified",
): Promise<UpdateResult> {
  const party = await getParty(slug, id);
  if (!party) return { ok: false, reason: "not_found" };
  if (!isActive(party)) return { ok: false, reason: "not_in_line" };
  if (onlyFrom && party.status !== onlyFrom) return { ok: false, reason: "wrong_status" };

  const now = new Date().toISOString();
  const updated: Party = { ...party, status: change.status };
  if (change.status === "notified") updated.notifiedAt = now;
  if (change.status === "seated") updated.seatedAt = now;
  if (change.status === "left") {
    updated.leftAt = now;
    updated.leftReason = change.leftReason;
  }

  await getBackend().saveParty(updated);
  return { ok: true, party: updated };
}
