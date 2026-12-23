import { beforeAll, describe, expect, it } from "vitest";

type Handler = (request: Request) => Promise<Response>;
let POST: Handler;
let getStoredRestaurant: typeof import("./restaurant-store").getStoredRestaurant;
let getTableStates: typeof import("./store").getTableStates;
let listParties: typeof import("./store").listParties;

beforeAll(async () => {
  ({ POST } = (await import("@/app/api/restaurants/route")) as unknown as { POST: Handler });
  ({ getStoredRestaurant } = await import("./restaurant-store"));
  ({ getTableStates, listParties } = await import("./store"));
});

let ip = 0;
const form = (name: string) => ({
  name,
  avgCheckPerPerson: 30,
  timeZone: "America/New_York",
  tables: [{ seats: 2, count: 2 }, { seats: 4, count: 1 }],
  menu: [{ name: "Lemon Soda", price: 4, group: "Drinks" }],
});
const post = (body: unknown, from = `10.7.0.${++ip}`) =>
  POST(new Request("http://localhost/api/restaurants", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": from },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));

describe("POST /api/restaurants", () => {
  it("opens an empty restaurant and returns three different PINs once", async () => {
    const name = `Maple Lantern ${Date.now()}`;
    const response = await post(form(name));
    expect(response.status).toBe(201);
    const { slug, pins } = await response.json();
    expect(slug).toMatch(/^maple-lantern-\d+$/);
    expect(new Set(Object.values(pins)).size).toBe(3);

    const stored = (await getStoredRestaurant(slug))!;
    expect(stored.name).toBe(name);
    expect(stored.tables.map((t) => t.seats)).toEqual([2, 2, 4]);
    expect(stored.menu[0]).toMatchObject({ id: "lemon-soda", price: 4, group: "Drinks" });
    expect(JSON.stringify(stored)).not.toContain(pins.owner);
    // Starts empty: no guests, every table free.
    expect(await listParties(slug)).toEqual([]);
    expect(Object.values(await getTableStates(stored)).every((t) => t.status === "available")).toBe(true);
  });

  it("never reuses a taken slug or the demo's", async () => {
    const name = `Twin Oak ${Date.now()}`;
    const first = await (await post(form(name))).json();
    const second = await (await post(form(name))).json();
    expect(second.slug).not.toBe(first.slug);
    expect(second.slug.startsWith(first.slug)).toBe(true);
    const demo = await (await post(form("Demo"))).json();
    expect(demo.slug).toMatch(/^demo-[0-9a-f]{4}$/);
  });

  it("refuses a bad form with a friendly 400", async () => {
    const response = await post({ ...form("Ok"), tables: [] });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/at least one table/);
    expect((await post("not json")).status).toBe(400);
  });

  it("allows 10 new restaurants per IP per day", async () => {
    const from = "10.7.9.9";
    for (let i = 0; i < 10; i++) expect((await post(form(`Limit ${i}`), from)).status).toBe(201);
    const response = await post(form("One too many"), from);
    expect(response.status).toBe(429);
    expect((await response.json()).error).toMatch(/try again tomorrow/);
    expect((await post(form("Other place"))).status).toBe(201);
  });

  it("many sign-ups sent at once still stop at 10", async () => {
    const from = "10.7.9.10";
    const answers = await Promise.all(Array.from({ length: 15 }, (_, i) => post(form(`Burst ${i} ${Date.now()}`), from)));
    expect(answers.filter((r) => r.status === 201)).toHaveLength(10);
    expect(answers.filter((r) => r.status === 429)).toHaveLength(5);
  });
});
