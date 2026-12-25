// Party storage. Uses Upstash Redis when credentials are set (needed on Vercel,
// where serverless functions don't share memory); otherwise an in-memory store
// so local dev works with no setup.

import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { cleanLine } from "./clean-text";
import type { WaitRange } from "./estimate";
import type { Language } from "./i18n/language";
import { activeInOrder } from "./line";
import { isActive, type LeftReason, type Party, type PreorderItem } from "./party";
import { DEMO_SLUG, type Restaurant } from "./restaurants";
import { withoutCommand } from "./safe-error";
import { busyTableIds, changeTable, demoTableStates, freeTableStates, type TableChange, type TableStates } from "./tables";

// Vercel preview deployments share production's Redis, so each preview BRANCH gets its own
// key namespace: testing a preview can never touch the live demo line or another branch.
// (Per branch, not per deployment, so the data survives new pushes to the same branch.)
// LINELESS_KEY_PREFIX overrides both (tests set it, so they can never touch live keys).
const previewBranch = (process.env.VERCEL_GIT_COMMIT_REF ?? "unknown").replace(/[^a-zA-Z0-9-]/g, "-");
const NS =
  process.env.LINELESS_KEY_PREFIX?.trim() ||
  (process.env.VERCEL_ENV === "preview" ? `tt-preview-${previewBranch}` : "tt");

// Key for anything else kept per restaurant (restaurant records, PIN counters).
export const storeKey = (...parts: string[]) => [NS, ...parts].join(":");

// Keys: one JSON value per party, one sorted set per restaurant (member = party id,
// score = join time) that keeps the line in order, and one JSON value with every table's state.
const partyKey = (id: string) => `${NS}:party:${id}`;
const queueKey = (slug: string) => `${NS}:queue:${slug}`;
const tablesKey = (slug: string) => `${NS}:tables:${slug}`;

// ---- How long guests are kept ----
// A guest's record (name, party size, times, order) deletes itself this many days after they joined.
// Insights looks back 7 days. The demo's PINs are public, so anyone can read its line: one day there.
// /privacy tells guests these numbers.
export const KEEP_PARTY_DAYS = 30;
export const KEEP_DEMO_PARTY_DAYS = 1;
const DAY_MS = 24 * 60 * 60_000;
const KEEP_MS = KEEP_PARTY_DAYS * DAY_MS;

const deleteAtMs = (party: Party) =>
  Date.parse(party.joinedAt) + (party.restaurantSlug === DEMO_SLUG ? KEEP_DEMO_PARTY_DAYS : KEEP_PARTY_DAYS) * DAY_MS;
const secondsToKeep = (party: Party) => Math.max(1, Math.ceil((deleteAtMs(party) - Date.now()) / 1000));

type Backend = {
  getParty(id: string): Promise<Party | null>;
  saveParty(party: Party): Promise<void>;
  // Saves a party only if that id isn't taken yet. False = it was.
  insertParty(party: Party): Promise<boolean>;
  // Saves `next` only if the stored party still equals `prev` (compare-and-set), so two
  // writers can't silently undo each other — e.g. a pre-order save reverting a Notify.
  replaceParty(prev: Party, next: Party): Promise<boolean>;
  addToQueue(slug: string, id: string, joinedAtMs: number): Promise<void>;
  // Oldest first; `sinceMs` = only those who joined at or after it.
  queueIds(slug: string, sinceMs?: number): Promise<string[]>;
  lastQueueIds(slug: string, count: number): Promise<string[]>;
  getParties(ids: string[]): Promise<(Party | null)[]>;
  // Removes exactly these parties (records + queue entries), leaving any party that
  // joined in the meantime untouched.
  deleteParties(slug: string, ids: string[]): Promise<void>;
  // null until the restaurant's tables are first saved.
  getTables(slug: string): Promise<TableStates | null>;
  // Compare-and-set like replaceParty; `prev` null = "only if nothing is saved yet".
  replaceTables(slug: string, prev: TableStates | null, next: TableStates): Promise<boolean>;
  // Plain JSON values by full key (restaurant records). replaceJson is compare-and-set like
  // replaceTables: `prev` null = "only if the key is empty".
  getJson<T>(key: string): Promise<T | null>;
  replaceJson(key: string, prev: unknown, next: unknown): Promise<boolean>;
  // Counter that starts a fresh window of `ttlSeconds` on its first hit. Returns the new count.
  increment(key: string, ttlSeconds: number): Promise<number>;
  count(key: string): Promise<number>;
  decrement(key: string): Promise<void>;
  // Plain JSON value that expires by itself.
  setJson(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  deleteKeys(keys: string[]): Promise<void>;
  // Gives guests saved before records had an end date one as well, `graceMs` from now at the earliest.
  giveOldPartiesAnEnd(graceMs: number): Promise<void>;
};

// Runs atomically inside Redis. Parties are stored as JSON.stringify(party), and reading
// then re-stringifying gives back the exact same text, so a string compare is enough.
// KEEPTTL: a key that was due to expire still does.
// An empty ARGV[1] means "only if the key doesn't exist yet" (GET returns false then).
const REPLACE_IF_UNCHANGED = `
local current = redis.call('GET', KEYS[1])
if current == ARGV[1] or (current == false and ARGV[1] == '') then
  redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
  return 1
end
return 0`;

const INCREMENT_WITH_WINDOW = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n`;

// Take one back (only while the window is live, so an expired key never comes back at -1).
const DECREMENT_IF_LIVE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return redis.call('DECR', KEYS[1]) end
return 0`;

function redisBackend(redis: Redis): Backend {
  return {
    getParty: (id) => redis.get<Party>(partyKey(id)),
    saveParty: async (party) => {
      await redis.set(partyKey(party.id), party, { ex: secondsToKeep(party) });
    },
    insertParty: async (party) =>
      (await redis.set(partyKey(party.id), party, { nx: true, ex: secondsToKeep(party) })) !== null,
    replaceParty: async (prev, next) => {
      const replaced = await redis.eval<string[], number>(
        REPLACE_IF_UNCHANGED,
        [partyKey(next.id)],
        [JSON.stringify(prev), JSON.stringify(next)],
      );
      return replaced === 1;
    },
    addToQueue: async (slug, id, joinedAtMs) => {
      // Ids of guests whose records are gone by now leave the list with every new join.
      await redis
        .pipeline()
        .zadd(queueKey(slug), { score: joinedAtMs, member: id })
        .zremrangebyscore(queueKey(slug), 0, Date.now() - KEEP_MS)
        .expire(queueKey(slug), KEEP_MS / 1000)
        .exec();
    },
    queueIds: (slug, sinceMs) =>
      sinceMs === undefined
        ? redis.zrange<string[]>(queueKey(slug), 0, -1)
        : redis.zrange<string[]>(queueKey(slug), sinceMs, "+inf", { byScore: true }),
    lastQueueIds: (slug, count) => redis.zrange<string[]>(queueKey(slug), -count, -1),
    getParties: (ids) =>
      ids.length === 0 ? Promise.resolve([]) : redis.mget<(Party | null)[]>(...ids.map(partyKey)),
    deleteParties: async (slug, ids) => {
      if (ids.length === 0) return;
      await redis.zrem(queueKey(slug), ...ids);
      await redis.del(...ids.map(partyKey));
    },
    getTables: (slug) => redis.get<TableStates>(tablesKey(slug)),
    replaceTables: async (slug, prev, next) => {
      const replaced = await redis.eval<string[], number>(
        REPLACE_IF_UNCHANGED,
        [tablesKey(slug)],
        [prev === null ? "" : JSON.stringify(prev), JSON.stringify(next)],
      );
      return replaced === 1;
    },
    getJson: (key) => redis.get(key),
    replaceJson: async (key, prev, next) => {
      const replaced = await redis.eval<string[], number>(
        REPLACE_IF_UNCHANGED,
        [key],
        [prev === null ? "" : JSON.stringify(prev), JSON.stringify(next)],
      );
      return replaced === 1;
    },
    increment: (key, ttlSeconds) => redis.eval<string[], number>(INCREMENT_WITH_WINDOW, [key], [String(ttlSeconds)]),
    count: async (key) => Number((await redis.get<number>(key)) ?? 0),
    decrement: async (key) => {
      await redis.eval<string[], number>(DECREMENT_IF_LIVE, [key], []);
    },
    setJson: async (key, value, ttlSeconds) => {
      await redis.set(key, value, { ex: ttlSeconds });
    },
    deleteKeys: async (keys) => {
      if (keys.length > 0) await redis.del(...keys);
    },
    giveOldPartiesAnEnd: async (graceMs) => {
      const earliest = Date.now() + graceMs;
      let cursor = "0";
      do {
        const [next, keys] = await redis.scan(cursor, { match: partyKey("*"), count: 200 });
        cursor = String(next);
        if (keys.length === 0) continue;
        const parties = await redis.mget<(Party | null)[]>(...keys);
        const batch = redis.pipeline();
        keys.forEach((key, i) => {
          const end = parties[i] ? deleteAtMs(parties[i]) : NaN;
          // NX: a record that already has an end keeps it.
          batch.expireat(key, Math.ceil(Math.max(earliest, end || 0) / 1000), "NX");
        });
        await batch.exec();
      } while (cursor !== "0");
    },
  };
}

type Counter = { n: number; expiresAt: number };
type MemoryData = {
  parties: Map<string, Party>;
  queues: Map<string, string[]>;
  tables: Map<string, TableStates>;
  json: Map<string, string>;
  counters: Map<string, Counter>;
};

function memoryBackend(): Backend {
  // Kept on globalThis so the data survives hot reloads in `next dev`.
  const holder = globalThis as typeof globalThis & { __tableTimeMemory?: MemoryData };
  holder.__tableTimeMemory ??= { parties: new Map(), queues: new Map(), tables: new Map(), json: new Map(), counters: new Map() };
  const data = holder.__tableTimeMemory;
  // A dev server started before these existed has a memory store without them.
  data.tables ??= new Map();
  data.json ??= new Map();
  data.counters ??= new Map();
  const liveCounter = (key: string) => {
    const counter = data.counters.get(key);
    return counter && counter.expiresAt > Date.now() ? counter : null;
  };
  const liveParty = (id: string) => {
    const party = data.parties.get(id);
    if (party && deleteAtMs(party) <= Date.now()) data.parties.delete(id);
    return data.parties.get(id) ?? null;
  };

  return {
    getParty: async (id) => liveParty(id),
    saveParty: async (party) => {
      data.parties.set(party.id, party);
    },
    insertParty: async (party) => {
      if (liveParty(party.id)) return false;
      data.parties.set(party.id, party);
      return true;
    },
    replaceParty: async (prev, next) => {
      const current = liveParty(next.id);
      if (!current || JSON.stringify(current) !== JSON.stringify(prev)) return false;
      data.parties.set(next.id, next);
      return true;
    },
    // Parties join in time order, so appending keeps the list sorted.
    addToQueue: async (slug, id) => {
      const queue = (data.queues.get(slug) ?? []).filter(liveParty);
      if (!queue.includes(id)) data.queues.set(slug, [...queue, id]);
    },
    queueIds: async (slug, sinceMs) =>
      (data.queues.get(slug) ?? []).filter((id) => sinceMs === undefined || Date.parse(liveParty(id)?.joinedAt ?? "") >= sinceMs),
    lastQueueIds: async (slug, count) => (data.queues.get(slug) ?? []).slice(-count),
    getParties: async (ids) => ids.map(liveParty),
    deleteParties: async (slug, ids) => {
      const removing = new Set(ids);
      data.queues.set(slug, (data.queues.get(slug) ?? []).filter((id) => !removing.has(id)));
      ids.forEach((id) => data.parties.delete(id));
    },
    getTables: async (slug) => data.tables.get(slug) ?? null,
    replaceTables: async (slug, prev, next) => {
      const current = data.tables.get(slug) ?? null;
      if (JSON.stringify(current) !== JSON.stringify(prev)) return false;
      data.tables.set(slug, next);
      return true;
    },
    // Stored as text and parsed on read, so callers get a fresh copy (like Redis).
    getJson: async (key) => {
      const text = data.json.get(key);
      return text === undefined ? null : JSON.parse(text);
    },
    replaceJson: async (key, prev, next) => {
      const current = data.json.get(key) ?? null;
      if (current !== (prev === null ? null : JSON.stringify(prev))) return false;
      data.json.set(key, JSON.stringify(next));
      return true;
    },
    increment: async (key, ttlSeconds) => {
      const counter = liveCounter(key) ?? { n: 0, expiresAt: Date.now() + ttlSeconds * 1000 };
      const next = { ...counter, n: counter.n + 1 };
      data.counters.set(key, next);
      return next.n;
    },
    count: async (key) => liveCounter(key)?.n ?? 0,
    decrement: async (key) => {
      const counter = liveCounter(key);
      if (counter) data.counters.set(key, { ...counter, n: counter.n - 1 });
    },
    // The in-memory store only lives as long as the server, so it skips the expiry.
    setJson: async (key, value) => {
      data.json.set(key, JSON.stringify(value));
    },
    deleteKeys: async (keys) => {
      for (const key of keys) {
        data.json.delete(key);
        data.counters.delete(key);
      }
    },
    // Every read above already checks the date.
    giveOldPartiesAnEnd: async () => {},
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
      "[LineLess] No Redis credentials found (KV_REST_API_* or UPSTASH_REDIS_REST_*). " +
        "Using an in-memory store: data resets on restart and is NOT shared between serverless instances.",
    );
    backend = memoryBackend();
  }
  return backend;
}

const ID_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

const idFrom = (bytes: Uint8Array) => Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("");

// The id in a guest's status link is all it takes to open that page, so it has to be impossible to guess.
function newId(): string {
  return idFrom(crypto.getRandomValues(new Uint8Array(16)));
}

// The id for a new party. A phone sends the same random `tryId` when it asks again after a lost
// answer, and the same try always gives the same id, so it can only ever make one party.
export function partyIdFor(slug: string, tryId: unknown, name: string): string {
  if (typeof tryId !== "string" || !/^[0-9a-f]{32}$/.test(tryId)) return newId();
  return idFrom(createHash("sha256").update(`${slug}:${tryId}:${cleanLine(name).toLowerCase()}`).digest().subarray(0, 16));
}

// quotedMinutes = the estimate shown at join time (midpoint of the range).
// joinedAtMs is only set by the stage "Add sample guests" helper; real guests join now.
// walkIn: added by the host for a party standing at the stand (no phone).
// sample: made by the home page's one-tap sample line.
// madeUp: a guest no person added.
export async function createParty(
  slug: string,
  name: string,
  size: number,
  quotedMinutes: number | null,
  joinedAtMs = Date.now(),
  walkIn = false,
  sample = false,
  madeUp = false,
): Promise<Party> {
  const party = newParty(newId(), slug, name, size, quotedMinutes, new Date(joinedAtMs), {
    ...(walkIn ? { walkIn: true } : {}),
    ...(sample ? { sample: true } : {}),
    ...(madeUp ? { madeUp: true } : {}),
  });
  const store = getBackend();
  await store.saveParty(party);
  await store.addToQueue(slug, party.id, joinedAtMs);
  return party;
}

function newParty(
  id: string,
  slug: string,
  name: string,
  size: number,
  quotedMinutes: number | null,
  joinedAt: Date,
  marks: Pick<Party, "walkIn" | "sample" | "madeUp" | "quotedRange">,
): Party {
  return {
    id,
    restaurantSlug: slug,
    name: cleanLine(name),
    size,
    status: "waiting",
    leftReason: null,
    joinedAt: joinedAt.toISOString(),
    notifiedAt: null,
    seatedAt: null,
    leftAt: null,
    quotedMinutes,
    preorder: [],
    preorderUpdatedAt: null,
    ...marks,
  };
}

// Puts a party in line under `id` (from partyIdFor). Asked again with the same id, it gives back the
// party already there, and first finishes a join that was only half saved. If the party size was fixed
// before asking again, the party in line gets the new one. No quote = no table seats them, so no time is kept.
export async function joinLine(
  slug: string,
  id: string,
  name: string,
  size: number,
  quote: WaitRange | null,
  walkIn = false,
): Promise<Party> {
  const store = getBackend();
  const now = new Date();
  const quotedMinutes = quote?.mid ?? null;
  const quotedRange = quote
    ? { low: quote.low, high: quote.high, ...(quote.tableFree ? { tableFree: quote.tableFree } : {}), at: now.toISOString() }
    : undefined;
  const party = newParty(id, slug, name, size, quotedMinutes, now, { quotedRange, ...(walkIn ? { walkIn: true } : {}) });
  const isNew = await store.insertParty(party);
  const saved = isNew ? party : ((await savedParty(slug, id)) ?? party);
  await store.addToQueue(slug, id, new Date(saved.joinedAt).getTime());
  if (saved.name === party.name && saved.size === size) return saved;

  const fixed = await updateParty(slug, id, (p) => (p.status === "waiting" ? { ...p, name: party.name, size, quotedMinutes, quotedRange } : "wrong_status"));
  return fixed.ok ? fixed.party : saved;
}

// Nobody waits in line this long. A party still "in line" after it was left over from another day.
export const IN_LINE_MAX_MS = 12 * 60 * 60_000;

// Reads a left-over party as one the restaurant removed (never a walkaway), so last night's guests
// aren't first in line today. Only how it is read: the saved record is not touched.
function closedIfLeftOver(party: Party, now: number): Party {
  const ended = new Date(party.joinedAt).getTime() + IN_LINE_MAX_MS;
  if (!isActive(party) || !(now >= ended)) return party;
  return { ...party, status: "left", leftReason: "removed", leftAt: new Date(ended).toISOString() };
}

// The party exactly as saved, which compare-and-set needs.
async function savedParty(slug: string, id: string): Promise<Party | null> {
  const party = await getBackend().getParty(id);
  return party && party.restaurantSlug === slug ? party : null;
}

// Returns null if the party doesn't exist or belongs to another restaurant.
export async function getParty(slug: string, id: string): Promise<Party | null> {
  const party = await savedParty(slug, id);
  return party && closedIfLeftOver(party, Date.now());
}

// Everyone who joined in the last day, oldest first: all that tonight's screens need. Reading every party
// ever made each look slower with every night. Insights asks for its own, longer window.
export const RECENT_MS = 24 * 60 * 60_000;
// The wait looks at the last 5 parties seated to see if the host uses the table map. Early in the evening
// those are from an earlier day, so some older parties are read too.
const SEATED_NEEDED = 5;
const OLDER_PARTIES = [15, 240]; // the second only if the first holds too few who were seated
export async function listParties(slug: string, sinceMs = Date.now() - RECENT_MS): Promise<Party[]> {
  const store = getBackend();
  let ids = await store.queueIds(slug, sinceMs);
  let parties = await store.getParties(ids);
  for (const extra of OLDER_PARTIES) {
    if (parties.filter((p) => p?.seatedAt).length >= SEATED_NEEDED) break;
    const last = await store.lastQueueIds(slug, ids.length + extra);
    if (last.length <= ids.length) break; // nobody older
    // Anyone who joined between the two reads is in both or only in `last`: keep each party once.
    ids = [...new Set([...last, ...ids])];
    parties = await store.getParties(ids);
    if (last.length < extra) break; // that was everyone
  }
  const now = Date.now();
  return parties
    .filter((p): p is Party => p !== null)
    .map((p) => closedIfLeftOver(p, now))
    .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
}

// 1-based place in line, or null if the party is seated or has left.
export async function positionOf(party: Party): Promise<number | null> {
  if (!isActive(party)) return null;
  const active = activeInOrder(await listParties(party.restaurantSlug));
  const index = active.findIndex((p) => p.id === party.id);
  return index === -1 ? null : index + 1;
}

// Deletes this restaurant's parties (host "Reset demo"), except people who joined at or after
// `keepSinceMs`. Only the parties read here are removed, so a guest who joins during the reset
// keeps their spot.
export async function resetRestaurant(slug: string, keepSinceMs = Infinity): Promise<number> {
  const store = getBackend();
  const all = await store.queueIds(slug);
  const recent = Number.isFinite(keepSinceMs) ? await store.getParties(await store.queueIds(slug, keepSinceMs)) : [];
  const kept = new Set(recent.flatMap((p) => (p && !p.madeUp ? [p.id] : [])));
  const ids = all.filter((id) => !kept.has(id));
  await store.deleteParties(slug, ids);
  await dropPushTargets(ids);
  return ids.length;
}

// Guests saved before records had an end date (Dec 2026) get one too: 30 days after they joined, but never
// sooner than a week from the first run. Runs once per namespace; if it is cut off, the next server
// instance starts over, which changes nothing for records already done.
export const OLD_PARTY_GRACE_DAYS = 7;
let oldPartiesDone: Promise<void> | null = null;
export function endOldParties(): Promise<void> {
  oldPartiesDone ??= (async () => {
    const doneKey = storeKey("old-parties-done");
    if (await getBackend().getJson(doneKey)) return;
    await getBackend().giveOldPartiesAnEnd(OLD_PARTY_GRACE_DAYS * DAY_MS);
    await getBackend().replaceJson(doneKey, null, { at: new Date().toISOString() });
  })().catch((error) => {
    oldPartiesDone = null;
    console.error("[LineLess] Couldn't give older guest records an end date:", withoutCommand(error));
  });
  return oldPartiesDone;
}

// Deletes exactly these parties (the demo's finished made-up guests).
export const deleteParties = (slug: string, ids: string[]) => getBackend().deleteParties(slug, ids);

export type StatusChange =
  // tableId: the table the host notified them for. fireOrder: works out when their pre-order
  // will be ready; called on the exact party version being saved (retries see the latest order).
  | { status: "notified"; tableId?: string | null; fireOrder?: (party: Party) => string | null }
  // tableId: the table they were seated at (omitted = none, or keep the one they were notified for).
  // goneTableId: the table they were told, if the owner has removed it since (no longer a promise).
  | { status: "seated"; tableId?: string; goneTableId?: string }
  | { status: "left"; leftReason: LeftReason };

type UpdateFailure = "not_found" | "not_in_line" | "wrong_status" | "busy";

export type UpdateResult = { ok: true; party: Party } | { ok: false; reason: UpdateFailure };

const UPDATE_ATTEMPTS = 3;

// Read → change → compare-and-set, retried if someone else saved the party in between
// (e.g. the host taps Notify while the guest sends a pre-order). `change` returns the
// updated party, or a failure reason if the change isn't allowed.
async function updateParty(
  slug: string,
  id: string,
  change: (party: Party, now: string) => Party | UpdateFailure,
): Promise<UpdateResult> {
  for (let attempt = 0; attempt < UPDATE_ATTEMPTS; attempt++) {
    const party = await savedParty(slug, id);
    if (!party) return { ok: false, reason: "not_found" };
    if (isActive(party) && !isActive(closedIfLeftOver(party, Date.now()))) return { ok: false, reason: "not_in_line" };
    const updated = change(party, new Date().toISOString());
    if (typeof updated === "string") return { ok: false, reason: updated };
    if (await getBackend().replaceParty(party, updated)) return { ok: true, party: updated };
  }
  return { ok: false, reason: "busy" };
}

// Only parties still in line can change status. `onlyFrom` narrows that further
// (e.g. a no-show only makes sense for a party that was notified).
export async function updatePartyStatus(
  slug: string,
  id: string,
  change: StatusChange,
  onlyFrom?: "waiting" | "notified",
): Promise<UpdateResult> {
  const result = await updateParty(slug, id, (party, now) => {
    if (!isActive(party)) return "not_in_line";
    if (onlyFrom && party.status !== onlyFrom) return "wrong_status";

    const updated: Party = { ...party, status: change.status };
    if (change.status === "notified") {
      updated.notifiedAt = now;
      updated.tableId = change.tableId ?? null;
      updated.foodReadyAt = change.fireOrder?.(party) ?? null;
    }
    if (change.status === "seated") {
      // Another host told them a different table a moment ago: that promise wins.
      const told = party.tableId === change.goneTableId ? null : party.tableId;
      if (change.tableId && told && told !== change.tableId) return "wrong_status";
      updated.seatedAt = now;
      if (change.goneTableId && !told) updated.tableId = null;
      if (change.tableId) updated.tableId = change.tableId;
    }
    if (change.status === "left") {
      updated.leftAt = now;
      updated.leftReason = change.leftReason;
    }
    return updated;
  });
  // Seated, left or removed: there's nothing left to alert them about. (Notify still needs it.)
  if (result.ok && change.status !== "notified") await dropPushTargets([id]);
  return result;
}

// Replaces the party's pre-order (guests can edit it). Only while still waiting:
// once notified, the kitchen is already working from the last version.
export function setPreorder(slug: string, id: string, items: PreorderItem[]): Promise<UpdateResult> {
  return updateParty(slug, id, (party, now) => {
    if (!isActive(party)) return "not_in_line";
    if (party.status !== "waiting") return "wrong_status";
    return { ...party, preorder: items, preorderUpdatedAt: now };
  });
}

// ---- "Table ready" push address ----
// Kept under its own key, never on the Party: parties go out in API responses, this must not.

export type PushTarget = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  language: Language;
};

// Longer than any wait, so an address nobody cleaned up still goes away by itself.
export const PUSH_TARGET_TTL_SECONDS = 12 * 60 * 60;
const pushKey = (partyId: string) => storeKey("push", partyId);

// Only for a party that is still waiting. It is checked again AFTER saving, so an address can't be
// left behind when the host seats, calls or removes them at the same moment.
// Known gap: a new address saved in the same instant as the call can be deleted before the call reads it,
// so no alert goes out. Keeping it would be worse: a second tap on Notify could then alert them twice.
export async function savePushTarget(slug: string, id: string, target: PushTarget): Promise<"saved" | UpdateFailure> {
  const problem = async (): Promise<UpdateFailure | null> => {
    const party = await getParty(slug, id);
    if (!party) return "not_found";
    if (!isActive(party)) return "not_in_line";
    return party.status === "waiting" ? null : "wrong_status";
  };
  const before = await problem();
  if (before) return before;
  try {
    await getBackend().setJson(pushKey(id), target, PUSH_TARGET_TTL_SECONDS);
  } catch {
    // A new error on purpose: Upstash's own message repeats the command, address included, into the logs.
    throw new Error("Couldn't save a push address.");
  }
  const after = await problem();
  if (after) await dropPushTargets([id]);
  return after ?? "saved";
}

// Reads the address and deletes it: a party is notified once, so it's used once.
export async function takePushTarget(id: string): Promise<PushTarget | null> {
  const store = getBackend();
  type Claimed = PushTarget & { claimedBy?: string };
  const claimedBy = newId();
  let target = await store.getJson<Claimed>(pushKey(id));
  // Two requests can read it at the same moment, so only the one that marks it as its own may use it.
  // If the answer to that gets lost, the mark still shows it was ours. No mark at all means the guest
  // saved a new address in between (they switched language), so that one is tried once more.
  for (let tries = 0; tries < 2 && target && !target.claimedBy; tries++) {
    const read = target;
    const won = await store.replaceJson(pushKey(id), read, { ...read, claimedBy });
    if (!won) target = await store.getJson<Claimed>(pushKey(id));
    if (won || target?.claimedBy === claimedBy) {
      await dropPushTargets([id]);
      return read;
    }
  }
  return null;
}

// Never throws: the party was already seated or removed, and a failed cleanup must not turn that
// into an error for the host. The key expires on its own.
async function dropPushTargets(ids: string[]): Promise<void> {
  try {
    await getBackend().deleteKeys(ids.map(pushKey));
  } catch (error) {
    console.error("[LineLess] Couldn't delete a push address:", withoutCommand(error));
  }
}

// ---- Plain JSON values + counters (used by restaurant-store.ts) ----

export const readJson = <T>(key: string) => getBackend().getJson<T>(key);
export const replaceJson = (key: string, prev: unknown, next: unknown) => getBackend().replaceJson(key, prev, next);
export const increment = (key: string, ttlSeconds: number) => getBackend().increment(key, ttlSeconds);
export const readCount = (key: string) => getBackend().count(key);
export const decrement = (key: string) => getBackend().decrement(key);
export const clearCount = (key: string) => getBackend().deleteKeys([key]);

// ---- Tables ----

// Starting floor: the busy "Reset demo" floor for the demo, every table free for a real restaurant.
function initialTableStates(restaurant: Restaurant, now: number): TableStates {
  return restaurant.slug === DEMO_SLUG ? demoTableStates(restaurant.tables, now) : freeTableStates(restaurant.tables, now);
}

// Current state of every table. The first read saves the starting floor so every
// screen (and every serverless instance) sees the same starting point.
export async function getTableStates(restaurant: Restaurant): Promise<TableStates> {
  const store = getBackend();
  const saved = await store.getTables(restaurant.slug);
  if (saved) return saved;
  const initial = initialTableStates(restaurant, Date.now());
  if (await store.replaceTables(restaurant.slug, null, initial)) return initial;
  return (await store.getTables(restaurant.slug)) ?? initial;
}

export type TableUpdateResult =
  | { ok: true; tables: TableStates }
  | { ok: false; reason: "not_found" | "wrong_status" | "held" | "busy"; heldFor?: string };

// Read → change one table → compare-and-set the whole floor, retried on conflicts
// (two bussers tapping at once, or a busser and the host seating a party).
export async function updateTable(
  restaurant: Restaurant,
  tableId: string,
  change: TableChange,
): Promise<TableUpdateResult> {
  if (!restaurant.tables.some((t) => t.id === tableId)) return { ok: false, reason: "not_found" };
  const store = getBackend();
  for (let attempt = 0; attempt < UPDATE_ATTEMPTS; attempt++) {
    const current = await getTableStates(restaurant);
    const fallback = { status: "available" as const, partyId: null, since: new Date().toISOString() };
    const result = changeTable(current[tableId] ?? fallback, change, new Date().toISOString());
    if (!result.ok) return result;
    const next = { ...current, [tableId]: result.state };
    if (await store.replaceTables(restaurant.slug, current, next)) return { ok: true, tables: next };
  }
  return { ok: false, reason: "busy" };
}

// Drops the saved state of tables the owner removed. A removed table that is occupied or still held
// (a seat that raced the save) is kept, so that party is never lost; settings never reuses its
// id for a new table. Best effort: a busy floor just keeps the harmless leftover entries.
export async function pruneTables(restaurant: Restaurant): Promise<void> {
  const store = getBackend();
  const keep = new Set(restaurant.tables.map((t) => t.id));
  for (let attempt = 0; attempt < UPDATE_ATTEMPTS; attempt++) {
    const current = await store.getTables(restaurant.slug);
    if (!current || Object.keys(current).every((id) => keep.has(id))) return;
    const busy = busyTableIds(current, await listParties(restaurant.slug), new Date().toISOString());
    const next = Object.fromEntries(Object.entries(current).filter(([id]) => keep.has(id) || busy.has(id)));
    if (Object.keys(next).length === Object.keys(current).length) return;
    if (await store.replaceTables(restaurant.slug, current, next)) return;
  }
}

// "Reset demo": back to the realistic starting floor. false = the floor kept changing
// under us (staff tapping during the reset) and wasn't reset. `staying`: parties the reset kept.
// The table they sit at, or were told, stays theirs.
export async function resetTables(restaurant: Restaurant, staying: Party[] = []): Promise<boolean> {
  const ids = new Set(staying.filter((p) => p.status !== "left").map((p) => p.id));
  const isTheirs = (t: TableStates[string] | undefined) =>
    (t?.status === "occupied" && ids.has(t.partyId ?? "")) || (t?.status === "available" && ids.has(t.heldFor ?? ""));
  const store = getBackend();
  for (let attempt = 0; attempt < UPDATE_ATTEMPTS; attempt++) {
    const current = await store.getTables(restaurant.slug);
    const next = Object.fromEntries(
      Object.entries(initialTableStates(restaurant, Date.now())).map(([id, start]) => [id, isTheirs(current?.[id]) ? current![id] : start]),
    );
    if (await store.replaceTables(restaurant.slug, current, next)) return true;
  }
  return false;
}
