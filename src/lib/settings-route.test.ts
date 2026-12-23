// Owner settings: only the owner PIN of THIS restaurant opens them, the demo is read-only,
// and a table with guests at it can't be removed.

import { beforeAll, describe, expect, it, vi } from "vitest";
import { DEMO_RESTAURANT } from "./restaurants";
import type { Role } from "./roles";

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const DEMO_OWNER = "359148";

let GET: Handler;
let POST: Handler;
let slug: string;
let pins: Record<Role, string>;
let ip = 0;

beforeAll(async () => {
  vi.stubEnv("OWNER_PIN", DEMO_OWNER);
  vi.stubEnv("HOST_PIN", "713206");
  vi.stubEnv("STAFF_PIN", "482915");
  const route = (await import("@/app/api/r/[slug]/settings/route")) as unknown as { GET: Handler; POST: Handler };
  ({ GET, POST } = route);
  const { makePins, hashPins } = await import("./restaurant-pins");
  const { createRestaurant } = await import("./restaurant-store");
  const { buildTables } = await import("./restaurant-input");
  pins = makePins();
  slug = `settings-${Date.now().toString(36)}`;
  await createRestaurant({
    ...DEMO_RESTAURANT,
    slug,
    name: "Juniper Table",
    tables: buildTables([{ seats: 2, count: 2 }, { seats: 4, count: 2 }]),
    menu: [],
    createdAt: new Date().toISOString(),
    pins: await hashPins(pins),
  });
});

const call = (handler: Handler, target: string, pin: string, body?: unknown) =>
  handler(
    new Request(`http://localhost/api/r/${target}/settings`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", "x-host-pin": pin, "x-forwarded-for": `10.6.0.${++ip}` },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug: target }) },
  );

const form = (tables: { seats: number; count: number }[], menu: unknown[] = []) => ({
  name: "Juniper Table & Bar",
  avgCheckPerPerson: 42,
  timeZone: "America/Chicago",
  tables,
  menu,
});

describe("owner settings", () => {
  it("shows the current settings to the owner only", async () => {
    const ok = await call(GET, slug, pins.owner);
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body).toMatchObject({ name: "Juniper Table", editable: true, tables: [{ seats: 2, count: 2 }, { seats: 4, count: 2 }] });
    expect((await call(GET, slug, pins.host)).status).toBe(403);
    expect((await call(GET, slug, DEMO_OWNER)).status).toBe(401);
  });

  it("saves name, spend, time zone, tables and menu", async () => {
    const response = await call(POST, slug, pins.owner, form([{ seats: 2, count: 3 }, { seats: 4, count: 1 }], [{ name: "Iced Tea", price: 3.5, group: "Drinks" }]));
    expect(response.status).toBe(200);
    const { getRestaurant } = await import("./restaurant-store");
    const saved = (await getRestaurant(slug))!;
    expect(saved.name).toBe("Juniper Table & Bar");
    expect(saved.avgCheckPerPerson).toBe(42);
    expect(saved.timeZone).toBe("America/Chicago");
    expect(saved.tables.map((t) => t.id)).toEqual(["T1", "T2", "T3", "T5"]);
    expect(saved.menu.map((m) => m.name)).toEqual(["Iced Tea"]);
  });

  it("won't remove a table that has guests at it", async () => {
    const { getRestaurant } = await import("./restaurant-store");
    const { updateTable } = await import("./store");
    const restaurant = (await getRestaurant(slug))!;
    const seated = await updateTable(restaurant, "T5", { kind: "seat", partyId: "p-test", notifiedHere: new Set(), waiting: new Set() });
    expect(seated.ok).toBe(true);

    const minimums = (await (await call(GET, slug, pins.owner)).json()).minimums;
    expect(minimums).toMatchObject({ 2: 1, 4: 0 });

    const refused = await call(POST, slug, pins.owner, form([{ seats: 2, count: 0 }, { seats: 4, count: 1 }]));
    expect(refused.status).toBe(409);
    expect((await refused.json()).error).toMatch(/table for 2 has guests/i);
    expect((await getRestaurant(slug))!.tables).toHaveLength(4);

    // Removing the free ones still works: the seated 2-top (T5) stays.
    const ok = await call(POST, slug, pins.owner, form([{ seats: 2, count: 1 }, { seats: 4, count: 1 }]));
    expect(ok.status).toBe(200);
    expect((await getRestaurant(slug))!.tables.map((t) => t.id)).toEqual(["T3", "T5"]);
  });

  it("rejects a bad form with a friendly message", async () => {
    expect((await call(POST, slug, pins.owner, "{not json")).status).toBe(400);
    const empty = await call(POST, slug, pins.owner, { ...form([]), name: "" });
    expect(empty.status).toBe(400);
  });

  it("keeps the demo read-only", async () => {
    const view = await call(GET, "demo", DEMO_OWNER);
    expect(view.status).toBe(200);
    expect((await view.json()).editable).toBe(false);
    const save = await call(POST, "demo", DEMO_OWNER, form([{ seats: 2, count: 1 }]));
    expect(save.status).toBe(403);
  });

  it("says when the restaurant doesn't exist", async () => {
    expect((await call(GET, "no-such-place", pins.owner)).status).toBe(404);
  });

  it("keeps a seated table's saved state even if a save removes it (seat raced the save)", async () => {
    const { getRestaurant } = await import("./restaurant-store");
    const { getTableStates, pruneTables, updateTable } = await import("./store");
    const restaurant = (await getRestaurant(slug))!;
    // T3 (a 4-top) is free: seat someone there, then prune as if a save had just removed it.
    expect((await updateTable(restaurant, "T3", { kind: "seat", partyId: "p-race", notifiedHere: new Set(), waiting: new Set() })).ok).toBe(true);
    await pruneTables({ ...restaurant, tables: restaurant.tables.filter((t) => t.id !== "T3") });
    const states = await getTableStates(restaurant);
    expect(states.T3?.partyId).toBe("p-race");
    // Settings still can't remove the seated T3; a new 6-top gets the next number (T6).
    const grown = await call(POST, slug, pins.owner, form([{ seats: 2, count: 1 }, { seats: 4, count: 1 }, { seats: 6, count: 1 }]));
    expect(grown.status).toBe(200);
    expect((await getRestaurant(slug))!.tables.map((t) => t.id)).toEqual(["T3", "T5", "T6"]);
  });

  it("keeps the menu item id when the owner renames it in settings", async () => {
    await call(POST, slug, pins.owner, form([{ seats: 2, count: 1 }, { seats: 4, count: 1 }, { seats: 6, count: 1 }], [{ name: "Iced Tea", price: 3.5, group: "Drinks" }]));
    const view = await (await call(GET, slug, pins.owner)).json();
    const id = view.menu[0].id;
    await call(POST, slug, pins.owner, form([{ seats: 2, count: 1 }, { seats: 4, count: 1 }, { seats: 6, count: 1 }], [{ id, name: "Peach Iced Tea", price: 4, group: "Drinks" }]));
    const { getRestaurant } = await import("./restaurant-store");
    expect((await getRestaurant(slug))!.menu.map((m) => `${m.id}:${m.name}`)).toEqual([`${id}:Peach Iced Tea`]);
  });
});
