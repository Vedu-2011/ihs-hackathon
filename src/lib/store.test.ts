import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { tonightStats } from "./line";
import type { MenuItem } from "./restaurants";

type Store = typeof import("./store");
let store: Store;

const MENU: MenuItem[] = [{ id: "lemonade", name: "Lemonade", description: "", price: 4.5, group: "Drinks", prepMinutes: 3 }];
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

describe("tables in the store", () => {
  it("starts from the demo floor, walks a table through guests left → clean, and resets", async () => {
    const { DEMO_RESTAURANT } = await import("./restaurants");
    const restaurant = DEMO_RESTAURANT;

    const initial = await store.getTableStates(restaurant);
    expect(initial.T6.status).toBe("cleaning");
    expect(await store.getTableStates(restaurant)).toEqual(initial); // saved, not regenerated

    expect(await store.updateTable(restaurant, "T5", { kind: "clean" })).toEqual({ ok: false, reason: "wrong_status" });
    expect((await store.updateTable(restaurant, "T5", { kind: "guests-left" })).ok).toBe(true);
    expect((await store.updateTable(restaurant, "T5", { kind: "clean" })).ok).toBe(true);
    expect((await store.getTableStates(restaurant)).T5.status).toBe("available");
    expect(await store.updateTable(restaurant, "T99", { kind: "clean" })).toEqual({ ok: false, reason: "not_found" });

    await store.resetTables(restaurant);
    expect((await store.getTableStates(restaurant)).T5.status).toBe("occupied");
  });

  it("stores the table and food-ready time when a party is notified", async () => {
    const party = await store.createParty("tables-test", "Alex", 3, 6);
    const ready = "2026-11-05T02:14:00.000Z";
    const result = await store.updatePartyStatus(
      "tables-test",
      party.id,
      { status: "notified", tableId: "T5", fireOrder: () => ready },
      "waiting",
    );
    expect(result.ok && [result.party.tableId, result.party.foodReadyAt]).toEqual(["T5", ready]);
  });
});

describe("table holds under concurrency", () => {
  it("lets only one of two simultaneous holds win the same table", async () => {
    const { DEMO_RESTAURANT } = await import("./restaurants");
    const restaurant = DEMO_RESTAURANT;
    await store.resetTables(restaurant);
    await store.updateTable(restaurant, "T6", { kind: "clean" });
    expect((await store.getTableStates(restaurant)).T6.status).toBe("available");

    const none = new Set<string>();
    const waiting = new Set(["a", "b"]);
    const [first, second] = await Promise.all([
      store.updateTable(restaurant, "T6", { kind: "hold", partyId: "a", notifiedHere: none, waiting }),
      store.updateTable(restaurant, "T6", { kind: "hold", partyId: "b", notifiedHere: none, waiting }),
    ]);
    expect([first.ok, second.ok].filter(Boolean)).toHaveLength(1);
    const loser = first.ok ? second : first;
    expect(loser).toMatchObject({ ok: false, reason: "held" });
  });
});

describe("a party left in line from another day", () => {
  it("reads as removed after 12 hours, is no walkaway, and can't be called", async () => {
    vi.useFakeTimers({ now: T0 });
    const old = await store.createParty("overnight", "Alex", 2, 6);
    vi.setSystemTime(T0 + 11 * 60 * 60_000);
    expect((await store.getParty("overnight", old.id))?.status).toBe("waiting");

    vi.setSystemTime(T0 + 13 * 60 * 60_000);
    expect(await store.getParty("overnight", old.id)).toMatchObject({ status: "left", leftReason: "removed" });
    expect(await store.positionOf(old)).toBeNull();
    expect(tonightStats(await store.listParties("overnight"), Date.now(), 24, MENU)).toMatchObject({ waitingNow: 0, walkaways: 0 });
    expect(await store.updatePartyStatus("overnight", old.id, { status: "notified" })).toEqual({ ok: false, reason: "not_in_line" });
  });
});
