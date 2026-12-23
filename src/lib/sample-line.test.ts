import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/r/[slug]/sample-join/route";
import { POST as openRestaurant } from "@/app/api/restaurants/route";
import { MAX_SAMPLE_JOINS, SAMPLE_MAX_AGE_MS } from "./sample-line";
import { getRestaurant } from "./restaurant-store";
import { createParty, getParty, getTableStates, listParties, resetRestaurant, resetTables, updatePartyStatus, updateTable } from "./store";
import { tonightStats } from "./line";
import { tableViews } from "./tables";
import type { Party } from "./party";

let ip = 0;
const visitor = () => `10.8.0.${++ip}`;
async function join(slug = "demo", from = visitor(), body: unknown = {}) {
  const request = new Request(`http://localhost/api/r/${slug}/sample-join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": from },
    body: JSON.stringify(body),
  });
  const response = await POST(request, { params: Promise.resolve({ slug }) });
  return { status: response.status, body: (await response.json()) as { party: Party; error?: string } };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await resetRestaurant("demo");
  await resetTables((await getRestaurant("demo"))!);
  // Past the lock that stops two visitors from adding the sample guests twice.
  vi.setSystemTime(Date.now() + 60_000 * ++ip);
});
afterEach(() => vi.useRealTimers());

describe("POST /api/r/[slug]/sample-join", () => {
  it("adds three sample guests to an empty line and puts the visitor behind them", async () => {
    const { status, body } = await join();
    expect(status).toBe(201);
    const line = await listParties("demo");
    expect(line).toHaveLength(4);
    expect(line.every((p) => p.sample)).toBe(true);
    expect(body.party.status).toBe("waiting");
  });

  it("doesn't add sample guests when someone is already waiting", async () => {
    await createParty("demo", "Priya", 2, 5);
    await join();
    expect(await listParties("demo")).toHaveLength(2);
  });

  it("gives a visitor their own spot back", async () => {
    const from = visitor();
    const first = await join("demo", from);
    const again = await join("demo", from, { partyId: first.body.party.id });
    expect(again.status).toBe(200);
    expect(again.body.party.id).toBe(first.body.party.id);
  });

  it("clears old sample spots without counting them as walkaways, and never touches real guests", async () => {
    const real = await createParty("demo", "Priya", 2, 5);
    const old = await join();
    vi.setSystemTime(Date.now() + SAMPLE_MAX_AGE_MS + 1000);
    await join();
    expect(await getParty("demo", old.body.party.id)).toMatchObject({ status: "left", leftReason: "removed" });
    expect((await getParty("demo", real.id))?.status).toBe("waiting");
  });

  it("doesn't count a visitor who leaves the sample line as a walkaway", async () => {
    const { body } = await join();
    const real = await createParty("demo", "Priya", 2, 5);
    for (const id of [body.party.id, real.id]) await updatePartyStatus("demo", id, { status: "left", leftReason: "self" }, "waiting");
    expect(tonightStats(await listParties("demo"), Date.now(), 30, [])).toMatchObject({ walkaways: 1, lostRevenue: 60 });
  });

  it("refuses any restaurant that isn't the demo", async () => {
    const opened = await openRestaurant(
      new Request("http://localhost/api/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": visitor() },
        body: JSON.stringify({
          name: `Birch Table ${Date.now()}`,
          avgCheckPerPerson: 30,
          timeZone: "America/New_York",
          tables: [{ seats: 2, count: 1 }],
          menu: [],
        }),
      }),
    );
    const { slug } = (await opened.json()) as { slug: string };
    expect((await join(slug)).status).toBe(403);
    expect(await listParties(slug)).toEqual([]);
  });

  it("stops one visitor from filling the line", async () => {
    const from = visitor();
    for (let i = 0; i < MAX_SAMPLE_JOINS; i++) expect((await join("demo", from)).status).toBe(201);
    const refused = await join("demo", from);
    expect(refused.status).toBe(429);
    expect(refused.body.error).toMatch(/try again/i);
  });
});

describe("the sample floor", () => {
  it("gets tables back from visitors who called themselves and never sat down", async () => {
    const demo = (await getRestaurant("demo"))!;
    for (let i = 0; i < 16; i++) {
      const { body } = await join();
      const states = await getTableStates(demo);
      const views = tableViews(demo.tables, states, await listParties("demo"), Date.now());
      const table = views.find((t) => !t.reservedFor && t.status !== "occupied");
      expect(table, `visitor ${i + 1}`).toBeDefined();
      if (table!.status === "cleaning") await updateTable(demo, table!.id, { kind: "clean" });
      const id = body.party.id;
      const hold = { kind: "hold", partyId: id, notifiedHere: new Set<string>(), waiting: new Set([id]) } as const;
      expect((await updateTable(demo, table!.id, hold)).ok).toBe(true);
      await updatePartyStatus("demo", id, { status: "notified", tableId: table!.id });
      vi.setSystemTime(Date.now() + 4 * 60_000);
    }
  });

  it("never runs out of tables, however many visitors seat themselves", async () => {
    const demo = (await getRestaurant("demo"))!;
    for (let i = 0; i < 14; i++) {
      const { body } = await join();
      const states = await getTableStates(demo);
      const table = demo.tables.find((t) => states[t.id].status === "cleaning" && t.seats >= 2);
      expect(table, `visitor ${i + 1}`).toBeDefined();
      expect((await updateTable(demo, table!.id, { kind: "clean" })).ok).toBe(true);
      const party = body.party.id;
      const waiting = new Set([party]);
      expect((await updateTable(demo, table!.id, { kind: "seat", partyId: party, notifiedHere: new Set(), waiting })).ok).toBe(true);
      await updatePartyStatus("demo", party, { status: "seated", tableId: table!.id });
      vi.setSystemTime(Date.now() + 60_000);
    }
  });
});
