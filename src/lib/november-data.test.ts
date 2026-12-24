// v2 opens on the same database the November app (commit 6d1dd4b) wrote to. This starts from the keys and
// values that version saved and goes through the Redis code, with a stand-in for the Redis server.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ values: new Map<string, string>(), sets: new Map<string, [number, string][]>() }));

vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(key: string) {
      return JSON.parse(db.values.get(key) ?? "null");
    }
    async mget(...keys: string[]) {
      return Promise.all(keys.map((k) => this.get(k)));
    }
    async zrange(key: string) {
      return [...(db.sets.get(key) ?? [])].sort((a, b) => a[0] - b[0]).map(([, member]) => member);
    }
    // The only script these tests reach is "replace if unchanged".
    async eval(_script: string, [key]: string[], [prev, next]: string[]) {
      if ((db.values.get(key) ?? "") !== prev) return 0;
      db.values.set(key, next);
      return 1;
    }
  },
}));

let store: typeof import("./store");
let demo: typeof import("./restaurants").DEMO_RESTAURANT;
let lineWithEstimates: typeof import("./wait").lineWithEstimates;

const NOW = new Date("2026-11-04T19:00:00.000Z").getTime();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

// Exactly the fields November saved, in its order. No `sample` and no later additions.
const november = (id: string, extra: object) => ({
  id, restaurantSlug: "demo", name: id, size: 2, status: "waiting", leftReason: null, joinedAt: ago(10),
  notifiedAt: null, seatedAt: null, leftAt: null, quotedMinutes: 6, preorder: [], ...extra,
});
const parties = [
  november("oldest", { quotedMinutes: null }), // before estimates and pre-orders existed
  november("ordered", { joinedAt: ago(9), preorder: [{ itemId: "lemonade", qty: 2 }], preorderUpdatedAt: ago(8) }),
  november("called", { joinedAt: ago(8), status: "notified", notifiedAt: ago(1), tableId: "T6", foodReadyAt: ago(-4) }),
  november("walkin", { joinedAt: ago(7), walkIn: true }),
  november("eating", { joinedAt: ago(30), status: "seated", seatedAt: ago(20), tableId: "T1" }),
];

beforeAll(async () => {
  vi.stubEnv("KV_REST_API_URL", "http://stand-in.invalid");
  vi.stubEnv("KV_REST_API_TOKEN", "stand-in");
  vi.stubEnv("LINELESS_KEY_PREFIX", "");
  vi.stubEnv("VERCEL_ENV", "production");
  store = await import("./store");
  demo = (await import("./restaurants")).DEMO_RESTAURANT;
  ({ lineWithEstimates } = await import("./wait"));
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  db.values.clear();
  db.sets.clear();
  for (const p of parties) db.values.set(`tt:party:${p.id}`, JSON.stringify(p));
  db.sets.set("tt:queue:demo", parties.map((p) => [Date.parse(p.joinedAt), p.id]));
  // T6 is held for "called"; T10 was saved before holds existed, so it has no heldFor.
  const tables = Object.fromEntries(
    demo.tables.map((t) => [t.id, { status: "occupied", partyId: t.id === "T1" ? "eating" : null, since: ago(20), heldFor: null, heldAt: null }]),
  );
  db.values.set(
    "tt:tables:demo",
    JSON.stringify({
      ...tables,
      T6: { status: "available", partyId: null, since: ago(3), heldFor: "called", heldAt: ago(1) },
      T10: { status: "cleaning", partyId: null, since: ago(3) },
    }),
  );
});

afterEach(() => vi.useRealTimers());

describe("November's saved line and tables", () => {
  it("load in v2, in the same order, with a wait for everyone", async () => {
    const states = await store.getTableStates(demo);
    const line = lineWithEstimates(await store.listParties("demo"), demo.tables, states, NOW);
    expect(line.map((p) => p.id)).toEqual(["oldest", "ordered", "called", "walkin"]);
    expect(line.every((p) => p.estimate!.low >= 0)).toBe(true);
    expect((await store.getParty("demo", "ordered"))?.preorder).toEqual([{ itemId: "lemonade", qty: 2 }]);
    expect(states.T6.heldFor).toBe("called");
  });

  it("can still be worked: clean a table, call a party, seat the one already called", async () => {
    expect(await store.updateTable(demo, "T10", { kind: "clean" })).toMatchObject({ ok: true });
    expect(await store.updatePartyStatus("demo", "oldest", { status: "notified" })).toMatchObject({ ok: true });
    expect(await store.updatePartyStatus("demo", "called", { status: "seated" })).toMatchObject({ ok: true });
    expect(JSON.parse(db.values.get("tt:party:called")!)).toMatchObject({ status: "seated", tableId: "T6" });
  });

  it("read weeks later: nobody is still in line, and nothing saved was changed", async () => {
    const before = new Map(db.values);
    vi.setSystemTime(new Date("2026-12-26T18:00:00Z"));
    const later = await store.listParties("demo");
    expect(lineWithEstimates(later, demo.tables, await store.getTableStates(demo), Date.now())).toEqual([]);
    expect(later.find((p) => p.id === "eating")?.status).toBe("seated");
    expect(db.values).toEqual(before);
  });
});
