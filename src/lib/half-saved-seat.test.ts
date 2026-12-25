// Seating saves the table first and the guest second. If the database fails in between, the table says
// "taken" by a guest who is still in line. That table must free itself, like a left-behind hold does.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_RESTAURANT } from "./restaurants";
import { HOLD_GRACE_MS } from "./tables";

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

let seat: Handler, notify: Handler, join: Handler, queueGet: Handler;
let slug: string;
let hostPin: string;

beforeAll(async () => {
  seat = (await import("@/app/api/r/[slug]/parties/[id]/seat/route")).POST as unknown as Handler;
  notify = (await import("@/app/api/r/[slug]/parties/[id]/notify/route")).POST as unknown as Handler;
  join = (await import("@/app/api/r/[slug]/parties/route")).POST as unknown as Handler;
  queueGet = (await import("@/app/api/r/[slug]/queue/route")).GET as unknown as Handler;
});

beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { makePins, hashPins } = await import("./restaurant-pins");
  const { createRestaurant } = await import("./restaurant-store");
  const { buildTables } = await import("./restaurant-input");
  const pins = makePins();
  hostPin = pins.host;
  slug = `half-${Math.random().toString(36).slice(2, 10)}`;
  await createRestaurant({
    ...DEMO_RESTAURANT,
    slug,
    tables: buildTables([{ seats: 2, count: 3 }]),
    menu: [],
    createdAt: new Date().toISOString(),
    pins: await hashPins(pins),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

let ip = 0;
const call = async (handler: Handler, body?: unknown, id?: string) => {
  const response = await handler(
    new Request("http://localhost/api", {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", "x-host-pin": hostPin, "x-forwarded-for": `10.8.0.${++ip}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug, ...(id ? { id } : {}) }) },
  );
  return { status: response.status, body: await response.json() };
};
const joins = async (name: string) => (await call(join, { name, size: 2 })).body.party.id as string;
const table = async (id: string) => (await call(queueGet)).body.tables.find((t: { id: string }) => t.id === id);
const later = (ms: number) => vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + ms });

// The table is saved, then saving the guest fails.
async function seatFailsHalfway(id: string, body: unknown) {
  const { parties } = (globalThis as unknown as { __tableTimeMemory: { parties: Map<string, unknown> } }).__tableTimeMemory;
  const broken = vi.spyOn(parties, "set").mockImplementationOnce(() => {
    throw new Error("database gone");
  });
  expect((await call(seat, body, id)).status).toBe(500);
  expect(broken).toHaveBeenCalledTimes(1);
  broken.mockRestore();
}

describe("a seat that was only half saved", () => {
  it("frees its table again, for that guest or anyone else", async () => {
    const [ana, bo] = [await joins("Ana"), await joins("Bo")];
    await seatFailsHalfway(ana, { tableId: "T1" });
    later(HOLD_GRACE_MS + 1000);
    expect((await table("T1")).status).toBe("available");
    expect((await call(seat, { tableId: "T1" }, bo)).status).toBe(200);
    expect(await table("T1")).toMatchObject({ status: "occupied", partyId: bo });
  });

  it("leaves no ghost behind when the host then picks another table", async () => {
    const ana = await joins("Ana");
    await seatFailsHalfway(ana, { tableId: "T1" });
    expect((await call(seat, { tableId: "T2" }, ana)).status).toBe(200);
    later(HOLD_GRACE_MS + 1000);
    expect((await table("T1")).status).toBe("available");
    expect(await table("T2")).toMatchObject({ status: "occupied", partyId: ana });
  });

  it("a called guest can still be seated later at the table they were told", async () => {
    const [ana, bo] = [await joins("Ana"), await joins("Bo")];
    expect((await call(notify, { tableId: "T1" }, ana)).status).toBe(200);
    await seatFailsHalfway(ana, {});
    later(HOLD_GRACE_MS + 1000);
    expect(await table("T1")).toMatchObject({ status: "available", reservedFor: { partyId: ana } });
    expect((await call(seat, { tableId: "T1" }, bo)).status).toBe(409); // still promised to Ana
    expect((await call(seat, {}, ana)).status).toBe(200);
    expect(await table("T1")).toMatchObject({ status: "occupied", partyId: ana });
  });

  it("does not free a table while the seat may still be saving", async () => {
    const [ana, bo] = [await joins("Ana"), await joins("Bo")];
    await seatFailsHalfway(ana, { tableId: "T1" });
    expect((await call(seat, { tableId: "T1" }, bo)).status).toBe(409);
  });

  it("never frees a table where the guest really sits", async () => {
    const [ana, bo] = [await joins("Ana"), await joins("Bo")];
    expect((await call(seat, { tableId: "T1" }, ana)).status).toBe(200);
    later(3 * 60 * 60_000);
    expect(await table("T1")).toMatchObject({ status: "occupied", partyId: ana });
    expect((await call(seat, { tableId: "T1" }, bo)).status).toBe(409);
  });
});
