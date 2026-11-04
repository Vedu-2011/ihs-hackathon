import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { tonightStats } from "./line";
import type { MenuItem } from "./restaurants";

type Store = typeof import("./store");
let store: Store;

const MENU: MenuItem[] = [{ id: "lemonade", name: "Lemonade", description: "", price: 4.5, group: "Drinks" }];
const T0 = new Date("2026-11-04T19:00:00Z").getTime();

beforeAll(async () => {
  // Force the in-memory backend: never touch the real Redis from tests.
  for (const name of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
    vi.stubEnv(name, "");
  }
  vi.spyOn(console, "warn").mockImplementation(() => {});
  store = await import("./store");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("cancelling a pre-order (empty order)", () => {
  it("clears the order, stamps it as changed, and drops it from tonight's pre-order total", async () => {
    vi.useFakeTimers({ now: T0 });
    const party = await store.createParty("cancel-test", "Alex", 2, 6);

    const ordered = await store.setPreorder("cancel-test", party.id, [{ itemId: "lemonade", qty: 2 }]);
    expect(ordered.ok && ordered.party.preorder).toEqual([{ itemId: "lemonade", qty: 2 }]);
    const orderedAt = ordered.ok ? ordered.party.preorderUpdatedAt! : "";
    let parties = await store.listParties("cancel-test");
    expect(tonightStats(parties, Date.now(), 24, MENU).preorderRevenue).toBe(9);

    vi.setSystemTime(T0 + 30_000);
    const cancelled = await store.setPreorder("cancel-test", party.id, []);
    expect(cancelled.ok && cancelled.party.preorder).toEqual([]);
    // The host only highlights a strictly newer stamp, so the cancel must move it forward.
    expect(cancelled.ok && cancelled.party.preorderUpdatedAt! > orderedAt).toBe(true);
    parties = await store.listParties("cancel-test");
    expect(tonightStats(parties, Date.now(), 24, MENU).preorderRevenue).toBe(0);
  });

  it("is refused once the table is ready", async () => {
    const party = await store.createParty("cancel-test-2", "Sam", 2, 6);
    await store.setPreorder("cancel-test-2", party.id, [{ itemId: "lemonade", qty: 1 }]);
    await store.updatePartyStatus("cancel-test-2", party.id, { status: "notified" });

    const result = await store.setPreorder("cancel-test-2", party.id, []);
    expect(result).toEqual({ ok: false, reason: "wrong_status" });
  });
});
