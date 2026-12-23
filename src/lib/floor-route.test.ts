// The table map through the real route handlers: saving the room (conflicts, removed tables)
// and dropping a party on a table (the same Seat and Notify routes the buttons use).

import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FloorLayout } from "./floor";
import { DEMO_RESTAURANT, type Restaurant } from "./restaurants";
import type { Role } from "./roles";

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

let layoutPost: Handler, queueGet: Handler, seat: Handler, notify: Handler, settingsPost: Handler;
let store: typeof import("./store");
let slug: string;
let pins: Record<Role, string>;

beforeAll(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  layoutPost = (await import("@/app/api/r/[slug]/layout/route")).POST as unknown as Handler;
  queueGet = (await import("@/app/api/r/[slug]/queue/route")).GET as unknown as Handler;
  seat = (await import("@/app/api/r/[slug]/parties/[id]/seat/route")).POST as unknown as Handler;
  notify = (await import("@/app/api/r/[slug]/parties/[id]/notify/route")).POST as unknown as Handler;
  settingsPost = (await import("@/app/api/r/[slug]/settings/route")).POST as unknown as Handler;
  store = await import("./store");
  const { makePins, hashPins } = await import("./restaurant-pins");
  const { createRestaurant } = await import("./restaurant-store");
  const { buildTables } = await import("./restaurant-input");
  pins = makePins();
  slug = `floor-${Date.now().toString(36)}`;
  await createRestaurant({
    ...DEMO_RESTAURANT,
    slug,
    name: "Juniper Table",
    tables: buildTables([{ seats: 2, count: 3 }, { seats: 4, count: 3 }]), // T1–T3 seat 2, T4–T6 seat 4
    menu: [],
    createdAt: new Date().toISOString(),
    pins: await hashPins(pins),
  });
});

const call = (handler: Handler, body: unknown, params: Record<string, string> = {}, pin = pins.host) =>
  handler(
    new Request("http://localhost/api", {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", "x-host-pin": pin, "x-forwarded-for": "10.7.0.1" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug, ...params }) },
  );

const room = async (): Promise<FloorLayout> => (await (await call(queueGet, undefined)).json()).layout;
const restaurant = async (): Promise<Restaurant> => (await (await import("./restaurant-store")).getRestaurant(slug))!;
const tableState = async (id: string) => (await store.getTableStates(await restaurant()))[id];
const drop = (handler: Handler, partyId: string, tableId: string) => call(handler, { tableId }, { id: partyId });

describe("saving the room", () => {
  it("staff can't, hosts can; every screen then gets it", async () => {
    const start = await room();
    expect(start.version).toBe(0);
    const places = { ...start.places, T1: { x: 0, y: 20 } };
    expect((await call(layoutPost, { version: 0, places }, {}, pins.staff)).status).toBe(403);
    expect((await call(layoutPost, { version: 0, places })).status).toBe(200);
    expect(await room()).toEqual({ version: 1, places });
  });

  it("a second host who started from the old room is told, and nothing is overwritten", async () => {
    const before = await room();
    const mine = { ...before.places, T1: { x: 0, y: 30 } };
    const late = await call(layoutPost, { version: before.version - 1, places: mine });
    expect(late.status).toBe(409);
    expect(await room()).toEqual(before);
  });

  it("saving again after a lost reply is fine: the room is already mine", async () => {
    const before = await room();
    const again = await call(layoutPost, { version: before.version - 1, places: before.places });
    expect(again.status).toBe(200);
    expect(await room()).toEqual(before);
  });

  it("two saves at the same moment: exactly one wins", async () => {
    const { version, places } = await room();
    const saves = await Promise.all(
      [40, 50].map((y) => call(layoutPost, { version, places: { ...places, T1: { x: 0, y } } })),
    );
    expect(saves.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await room()).version).toBe(version + 1);
  });

  it("refuses a bad version or an overlapping room", async () => {
    const { version, places } = await room();
    for (const v of [undefined, -1, 1.5, "1"]) expect((await call(layoutPost, { version: v, places })).status).toBe(400);
    const overlap = await call(layoutPost, { version, places: { ...places, T1: places.T2 } });
    expect(overlap.status).toBe(400);
    expect((await overlap.json()).error).toMatch(/on top of another table/);
  });
});

describe("dropping a party on a table", () => {
  it("seats them there and remembers the table", async () => {
    const party = await store.createParty(slug, "Dana", 2, 5);
    expect((await drop(seat, party.id, "T1")).status).toBe(200);
    expect(await store.getParty(slug, party.id)).toMatchObject({ status: "seated", tableId: "T1" });
    expect(await tableState("T1")).toMatchObject({ status: "occupied", partyId: party.id });
  });

  it("a party too big for the table is refused, seat or notify", async () => {
    const party = await store.createParty(slug, "Omar", 4, 5);
    for (const handler of [seat, notify]) {
      const response = await drop(handler, party.id, "T2");
      expect(response.status).toBe(409);
      expect((await response.json()).error).toMatch(/too small for a party of 4/);
    }
    expect((await tableState("T2")).status).toBe("available");
    expect((await store.getParty(slug, party.id))?.status).toBe("waiting");
  });

  it("two hosts drop two parties on one table: one is seated, the other stays in line", async () => {
    const parties = [await store.createParty(slug, "Ines", 2, 5), await store.createParty(slug, "Theo", 2, 5)];
    const results = await Promise.all(parties.map((p) => drop(seat, p.id, "T2")));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = parties[results.findIndex((r) => r.status === 200)];
    const loser = parties[results.findIndex((r) => r.status === 409)];
    expect((await tableState("T2")).partyId).toBe(winner.id);
    expect((await store.getParty(slug, loser.id))?.status).toBe("waiting");
  });

  it("two hosts drop one party on two tables: only one table ends up taken", async () => {
    const party = await store.createParty(slug, "Rosa", 4, 5);
    const results = await Promise.all(["T4", "T5"].map((t) => drop(seat, party.id, t)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const at = (await store.getParty(slug, party.id))!.tableId!;
    const other = at === "T4" ? "T5" : "T4";
    expect(await tableState(at)).toMatchObject({ status: "occupied", partyId: party.id });
    expect((await tableState(other)).status).toBe("available");
  });

  it("one host seats a party while another tells them a different table: the promise is kept", async () => {
    // The seat route read the party just before the other host's Notify landed.
    const told = await store.createParty(slug, "Iris", 2, 5);
    await store.updatePartyStatus(slug, told.id, { status: "notified", tableId: "T3" });
    const late = await store.updatePartyStatus(slug, told.id, { status: "seated", tableId: "T2" });
    expect(late).toEqual({ ok: false, reason: "wrong_status" });
    await store.updatePartyStatus(slug, told.id, { status: "left", leftReason: "self" });

    // Same thing through the routes, at the same moment, whichever request starts first.
    const { updateTable } = store;
    for (const seatFirst of [true, false]) {
      await updateTable(await restaurant(), "T2", { kind: "guests-left" });
      await updateTable(await restaurant(), "T2", { kind: "clean" });
      expect((await tableState("T2")).status).toBe("available");
      const party = await store.createParty(slug, "Omar", 2, 5);
      const calls = [() => drop(seat, party.id, "T2"), () => drop(notify, party.id, "T3")];
      const results = await Promise.all((seatFirst ? calls : calls.reverse()).map((send) => send()));
      const now = (await store.getParty(slug, party.id))!;
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(now.tableId).toBe(now.status === "seated" ? "T2" : "T3");
      expect((await tableState("T2")).status).toBe(now.status === "seated" ? "occupied" : "available");
      if (now.status === "notified") await store.updatePartyStatus(slug, party.id, { status: "left", leftReason: "self" });
    }
    // Leave Table 2 taken and Table 3 empty, as they were: the next test removes Table 3.
    for (const party of await store.listParties(slug)) await updateTable(await restaurant(), "T3", { kind: "release", partyId: party.id });
    if ((await tableState("T2")).status === "available") {
      const party = await store.createParty(slug, "Nadia", 2, 5);
      expect((await drop(seat, party.id, "T2")).status).toBe(200);
    }
  });

  it("a party already told one table can't be dropped on another", async () => {
    const party = await store.createParty(slug, "Lena", 4, 5);
    expect((await drop(notify, party.id, "T6")).status).toBe(200);
    const free = (await tableState("T4")).status === "available" ? "T4" : "T5";
    const response = await drop(seat, party.id, free);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatch(/already told Table 6/);
    expect((await tableState(free)).status).toBe("available");
    expect((await drop(seat, party.id, "T6")).status).toBe(200);
  });
});

describe("a table removed while it is on the map", () => {
  it("disappears from the room, can't be dropped on, and an open editor can still save", async () => {
    const editing = await room();
    expect(editing.places.T3).toBeDefined();
    const saved = await call(
      settingsPost,
      { name: "Juniper Table", avgCheckPerPerson: 35, timeZone: "America/Chicago", tables: [{ seats: 2, count: 2 }, { seats: 4, count: 4 }], menu: [] },
      {},
      pins.owner,
    );
    expect(saved.status).toBe(200);
    const ids = (await restaurant()).tables.map((t) => t.id);
    expect(ids).not.toContain("T3");

    const party = await store.createParty(slug, "Milo", 2, 5);
    expect((await drop(seat, party.id, "T3")).status).toBe(404);
    expect((await store.getParty(slug, party.id))?.status).toBe("waiting");

    const response = await call(layoutPost, { version: editing.version, places: editing.places });
    expect(response.status).toBe(200);
    expect(Object.keys((await room()).places).sort()).toEqual([...ids].sort());
  });
});
