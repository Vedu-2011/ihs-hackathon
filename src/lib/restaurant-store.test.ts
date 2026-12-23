import { beforeAll, describe, expect, it, vi } from "vitest";
import type { StoredRestaurant } from "./restaurant-store";
import { DEMO_RESTAURANT } from "./restaurants";

type Mod = typeof import("./restaurant-store");
let mod: Mod;
let store: typeof import("./store");

beforeAll(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mod = await import("./restaurant-store");
  store = await import("./store");
});

function record(slug: string, name = "Blue Door Cafe"): StoredRestaurant {
  return {
    slug,
    name,
    avgCheckPerPerson: 25,
    menu: [],
    timeZone: "America/Chicago",
    tables: [{ id: "T1", number: 1, seats: 4 }],
    createdAt: "2026-12-23T08:00:00.000Z",
    pins: { staff: "x", host: "y", owner: "z" },
  };
}

describe("restaurant store", () => {
  it("uses the test key prefix", () => {
    expect(store.storeKey("restaurant", "a")).toBe("tt-test:restaurant:a");
  });

  it("returns the hard-coded demo, never a stored copy", async () => {
    expect(await mod.getRestaurant("demo")).toBe(DEMO_RESTAURANT);
    expect(await mod.createRestaurant(record("demo"))).toBe(false);
    expect(await mod.getRestaurant("demo")).toBe(DEMO_RESTAURANT);
  });

  it("creates only if the slug is free, and never returns PIN hashes", async () => {
    expect(await mod.createRestaurant(record("blue-door"))).toBe(true);
    expect(await mod.createRestaurant(record("blue-door", "Someone Else"))).toBe(false);
    const found = await mod.getRestaurant("blue-door");
    expect(found?.name).toBe("Blue Door Cafe");
    expect(found).not.toHaveProperty("pins");
  });

  it("says not found for unknown or malformed slugs", async () => {
    expect(await mod.getRestaurant("nope")).toBeNull();
    expect(await mod.getRestaurant("../x")).toBeNull();
    expect(await mod.getRestaurant("A")).toBeNull();
    expect(await mod.createRestaurant(record("Bad Slug"))).toBe(false);
  });

  it("edits with compare-and-set: two edits at once both land, in some order", async () => {
    await mod.createRestaurant(record("two-tabs"));
    const [a, b] = await Promise.all([
      mod.updateRestaurant("two-tabs", (r) => ({ ...r, name: `${r.name}!` })),
      mod.updateRestaurant("two-tabs", (r) => ({ ...r, avgCheckPerPerson: r.avgCheckPerPerson + 1 })),
    ]);
    expect(a.ok && b.ok).toBe(true);
    const after = await mod.getStoredRestaurant("two-tabs");
    expect(after).toMatchObject({ name: "Blue Door Cafe!", avgCheckPerPerson: 26 });
  });

  it("passes a refusal through and reports missing restaurants", async () => {
    await mod.createRestaurant(record("refuse"));
    expect(await mod.updateRestaurant("refuse", () => "table_in_use" as const)).toEqual({ ok: false, reason: "table_in_use" });
    expect(await mod.updateRestaurant("missing", (r) => r)).toEqual({ ok: false, reason: "not_found" });
  });

  it("starts a new restaurant with every table free (the demo keeps its busy floor)", async () => {
    await mod.createRestaurant(record("fresh-floor"));
    const r = (await mod.getRestaurant("fresh-floor"))!;
    expect(Object.values(await store.getTableStates(r)).map((t) => t.status)).toEqual(["available"]);
    expect((await store.getTableStates(DEMO_RESTAURANT)).T6.status).toBe("cleaning");
  });

  it("counts within a window", async () => {
    expect(await store.increment("tt-test:c", 60)).toBe(1);
    expect(await store.increment("tt-test:c", 60)).toBe(2);
    expect(await store.readCount("tt-test:c")).toBe(2);
    expect(await store.readCount("tt-test:none")).toBe(0);
  });
});
