// Second half of the security checks (see security-check.test.ts): what happens when the database
// is full of old parties, refuses a request, loses an answer, or the server dies between two saves.
// The real Upstash client talks to test-support/redis-stand-in.ts, which is not a real Redis.

import { createECDH, randomBytes, scryptSync } from "node:crypto";
import { errors as upstashErrors } from "@upstash/redis";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startStandIn, type StandIn } from "../../test-support/redis-stand-in";
import { loadRoutes } from "../../test-support/routes";
import type { LineEntry } from "./wait";
import type { TableView } from "./tables";

const sendNotification = vi.hoisted(() => vi.fn(async () => ({ statusCode: 201 })));
vi.mock("web-push", () => ({ sendNotification }));

let db: StandIn;
let r: Awaited<ReturnType<typeof loadRoutes>>;
const measured = (label: string, value: unknown) => console.info(`MEASURED ${label}: ${JSON.stringify(value)}`);

beforeAll(async () => {
  db = await startStandIn();
  vi.stubEnv("KV_REST_API_URL", db.url);
  vi.stubEnv("KV_REST_API_TOKEN", "local-stand-in");
  const curve = createECDH("prime256v1");
  vi.stubEnv("VAPID_PUBLIC_KEY", curve.generateKeys("base64url"));
  vi.stubEnv("VAPID_PRIVATE_KEY", curve.getPrivateKey("base64url"));
  r = await loadRoutes();
});
afterEach(() => {
  db.onRequest = () => "ok";
  vi.restoreAllMocks();
});
afterAll(() => db.close());

const text = (commands: (string | number)[][]) => JSON.stringify(commands);
const hostView = async (spot: { slug: string; pins: { host: string } }): Promise<{ parties: LineEntry[]; tables: TableView[] }> =>
  (await r.call("GET queue", spot.slug, { pin: spot.pins.host })).json();

function subscription() {
  const curve = createECDH("prime256v1");
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString("hex")}`,
    keys: { p256dh: curve.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") },
  };
}

describe("old parties pile up", () => {
  it("a look at an empty line costs about the same however many parties came before", async () => {
    const spot = await r.open();
    const { createParty, updatePartyStatus } = await import("./store");
    const rows = [];
    let made = 0;
    for (const target of [0, 100, 1000, 3000]) {
      while (made < target) {
        const batch = Math.min(100, target - made);
        vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - 2 * 86_400_000 }); // two days ago
        // 1 ms apart, so the newest ones are always half seated, half left.
        const parties = await Promise.all(Array.from({ length: batch }, (_, i) => createParty(spot.slug, "Old Guest", 2, 10, Date.now() + i)));
        await Promise.all(parties.map((p, i) => updatePartyStatus(spot.slug, p.id, i % 2 ? { status: "left", leftReason: "self" } : { status: "seated" })));
        vi.useRealTimers();
        made += batch;
      }
      const start = { ...db.stats };
      const times = [];
      for (let i = 0; i < 5; i++) {
        const from = performance.now();
        expect((await r.call("GET wait", spot.slug)).status).toBe(200);
        times.push(performance.now() - from);
      }
      rows.push({
        oldParties: target,
        kilobytesPerLook: Math.round((db.stats.bytesOut - start.bytesOut) / 5 / 102.4) / 10,
        commandsPerLook: (db.stats.commands - start.commands) / 5,
        medianMs: Math.round(times.sort((a, b) => a - b)[2]),
      });
    }
    measured("one look at an EMPTY line, by old parties", rows);
    expect(rows[3].kilobytesPerLook).toBeLessThan(rows[0].kilobytesPerLook + 10); // up to 15 older parties
  }, 120_000);

  it("a host who doesn't use the table map: no table is promised the next day either", async () => {
    const spot = await r.open();
    const { createParty, updatePartyStatus, listParties, getTableStates } = await import("./store");
    const { quoteFor, waitInfo } = await import("./wait");
    const { getRestaurant } = await import("./restaurant-store");
    const today = Date.now();
    vi.useFakeTimers({ toFake: ["Date"], now: today - 25 * 60 * 60_000 });
    for (let i = 0; i < 5; i++) {
      const party = await createParty(spot.slug, `Seated ${i}`, 2, 10);
      expect((await updatePartyStatus(spot.slug, party.id, { status: "seated" })).ok).toBe(true);
    }
    for (let i = 0; i < 40; i++) {
      const party = await createParty(spot.slug, `Gone ${i}`, 2, 10); // the last 40 that night all left
      expect((await updatePartyStatus(spot.slug, party.id, { status: "left", leftReason: "removed" })).ok).toBe(true);
    }
    vi.setSystemTime(today);
    const restaurant = (await getRestaurant(spot.slug))!;
    const quote = quoteFor(waitInfo(await listParties(spot.slug), restaurant.tables, await getTableStates(restaurant), Date.now()), 2)!;
    vi.useRealTimers();
    expect(quote.tableFree).toBeFalsy();
  });

  const DAY = 86_400_000;
  const record = (id: string) => [...db.raw.values].find(([key]) => key.endsWith(`party:${id}`))?.[1];

  it("a party's record deletes itself 30 days after joining, a demo guest's after one, and changes don't push that back", async () => {
    const spot = await r.open();
    const places: [string, number][] = [[spot.slug, 30], ["demo", 1]];
    for (const [slug, days] of places) {
      const guest = await r.join(slug, "Kept A While", 2);
      const due = Date.parse(guest.joinedAt) + days * DAY;
      expect(Math.abs(record(guest.id)!.expiresAt! - due)).toBeLessThan(5000);
      await r.call("POST leave", slug, { id: guest.id });
      expect(record(guest.id)!.value).toContain('"left"');
      expect(Math.abs(record(guest.id)!.expiresAt! - due)).toBeLessThan(5000);
    }
  });

  it("records from before that rule get an end too: 30 days after joining, but never within a week", async () => {
    const spot = await r.open();
    vi.resetModules(); // a server that has just started
    const { createParty, endOldParties } = await import("./store");
    const [old, recent, current] = [await createParty(spot.slug, "Old", 2, 10, Date.now() - 90 * DAY), await createParty(spot.slug, "Recent", 2, 10, Date.now() - 2 * DAY), await r.join(spot.slug, "Current")];
    for (const id of [old.id, recent.id]) record(id)!.expiresAt = null; // as they were saved before
    const kept = record(current.id)!.expiresAt;
    db.raw.values.delete([...db.raw.values.keys()].find((key) => key.endsWith("old-parties-done")) ?? "");
    await endOldParties();
    expect(Math.abs(record(old.id)!.expiresAt! - (Date.now() + 7 * DAY))).toBeLessThan(5000);
    expect(Math.abs(record(recent.id)!.expiresAt! - (Date.now() + 28 * DAY))).toBeLessThan(5000);
    expect(record(current.id)!.expiresAt).toBe(kept);
  });
});

describe("the database refuses a request", () => {
  // The break-in of Dec 24, 2026: a sign-in at the very moment the owner changed a PIN.
  it("a PIN changed while somebody signs in with it stays dead, also with the cookie they got", async () => {
    const spot = await r.open();
    const key = [...db.raw.values.keys()].find((k) => k.endsWith(`:restaurant:${spot.slug}`))!;
    const before = db.raw.values.get(key)!;
    const next = (await (await r.call("POST pins", spot.slug, { pin: spot.pins.owner, body: { role: "host" } })).json()).pin;
    const after = db.raw.values.get(key)!;
    db.raw.values.set(key, before);
    // The PIN has been checked, and the owner's change is saved before the answer goes out.
    let landed = false;
    db.onRequest = (commands) => {
      if (/DECR/i.test(text(commands)) && text(commands).includes("pinfail")) {
        db.raw.values.set(key, after);
        landed = true;
      }
      return "ok";
    };
    const signIn = await r.call("GET session", spot.slug, { pin: spot.pins.host });
    expect(landed).toBe(true);
    db.onRequest = () => "ok";
    const cookie = signIn.headers.get("set-cookie")?.split(";")[0];
    expect(cookie).toBeTruthy();
    expect((await r.call("GET queue", spot.slug, { pin: spot.pins.host, cookie })).status).toBe(401);
    expect((await r.call("GET queue", spot.slug, { pin: next })).status).toBe(200);
  });

  it("an owner PIN that is changed mid-request can't still hand out new PINs", async () => {
    const spot = await r.open();
    const key = [...db.raw.values.keys()].find((k) => k.endsWith(`:restaurant:${spot.slug}`))!;
    const before = db.raw.values.get(key)!;
    const next = (await (await r.call("POST pins", spot.slug, { pin: spot.pins.owner, body: { role: "owner" } })).json()).pin;
    const after = db.raw.values.get(key)!;
    db.raw.values.set(key, before);
    db.onRequest = (commands) => {
      if (text(commands).includes("newpins")) db.raw.values.set(key, after);
      return "ok";
    };
    const late = await r.call("POST pins", spot.slug, { pin: spot.pins.owner, body: { role: "host" } });
    db.onRequest = () => "ok";
    expect(late.status).toBe(409);
    expect(late.headers.get("set-cookie")).toBeNull();
    expect((await r.call("GET settings", spot.slug, { pin: next })).status).toBe(200);
    expect((await r.call("GET queue", spot.slug, { pin: spot.pins.host })).status).toBe(200);
  });

  it("two PIN changes at once: every PIN shown to an owner works", async () => {
    const spot = await r.open();
    const both = await Promise.all([1, 2].map(() => r.call("POST pins", spot.slug, { pin: spot.pins.owner, body: { role: "host" } })));
    const shown = await Promise.all(both.filter((a) => a.status === 200).map(async (a) => (await a.json()).pin));
    expect(shown.length).toBeGreaterThan(0);
    for (const pin of shown) expect((await r.call("GET queue", spot.slug, { pin })).status).toBe(200);
  });

  it("the server log never holds the guest's name, or a new restaurant's PIN hashes", async () => {
    const spot = await r.open();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const logged = () => errors.mock.calls.flat().map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : String(x))).join("\n");

    db.onRequest = (commands) => (text(commands).includes("Secret Guest") ? "refuse" : "ok");
    const joined = await r.call("POST join", spot.slug, { body: { name: "Secret Guest", size: 2 } });
    expect(joined.status).toBe(500);
    expect(await joined.text()).not.toContain("Secret Guest"); // the guest's own answer is clean
    expect(logged()).toContain("API error");
    expect(logged()).not.toContain("Secret Guest");

    db.onRequest = (commands) => (text(commands).includes("scrypt$") ? "refuse" : "ok");
    const opened = await r.call("POST restaurants", "", {
      body: { name: "Refused", avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: 2 }], menu: [] },
    });
    expect(opened.status).toBe(500);
    expect(logged()).not.toContain("scrypt$");

    // The demo tidies up a guest who joined long ago, and the database refuses that save.
    const { createParty } = await import("./store");
    await createParty("demo", "Secret Regular", 2, 10, Date.now() - 91 * 60_000);
    db.onRequest = (commands) => (text(commands).includes("Secret Regular") ? "refuse" : "ok");
    expect((await r.call("GET queue", "demo", { pin: "713206" })).status).toBe(200);
    expect(logged()).toContain("The sample line could not be refreshed");
    expect(logged()).not.toContain("Secret Regular");

    // An answer that arrives cut off.
    const { withoutCommand } = await import("./safe-error");
    const cutOff = withoutCommand(new upstashErrors.UpstashJSONParseError('[{"result":"{\\"name\\":\\"Secret Guest'));
    expect(cutOff).toContain("Unable to parse response body");
    expect(cutOff).toContain("\n    at ");
    expect(cutOff).not.toContain("Secret Guest");

    const salt = randomBytes(16);
    const from = performance.now();
    for (let i = 0; i < 20; i++) scryptSync(String(i), salt, 32);
    measured("minutes for one core here to try all 1,000,000 PINs against one hash", Math.round(((performance.now() - from) / 20) * 1e6 / 60_000));
  });
});

describe("the database does the work but its answer is lost", () => {
  const loseFirst = (match: (body: string) => boolean) => {
    let lost = 0;
    db.onRequest = (commands) => (lost === 0 && match(text(commands)) ? (lost++, "lose-answer") : "ok");
    return () => lost;
  };

  it("the host's answer gets lost: the guest is still alerted, once", async () => {
    const spot = await r.open();
    const guest = await r.join(spot.slug, "Unlucky", 2);
    expect((await r.call("POST alert", spot.slug, { id: guest.id, body: { subscription: subscription(), language: "en" } })).status).toBe(200);
    sendNotification.mockClear();
    const lost = loseFirst((body) => body.includes('\\"status\\":\\"notified\\"'));
    const notify = await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } });
    expect(lost()).toBe(1);
    const error = (await notify.json()).error;
    measured("host sees after a lost answer", { status: notify.status, error });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const saved = (await hostView(spot)).parties[0];
    expect(saved).toMatchObject({ status: "notified", tableId: "T1" });
    expect(notify.status).toBe(409);
    expect(sendNotification).toHaveBeenCalledTimes(1);
    sendNotification.mockClear();

    // Same steps without the lost answer: the alert goes out. (So the check above can see an alert.)
    const other = await r.join(spot.slug, "Lucky", 2);
    await r.call("POST alert", spot.slug, { id: other.id, body: { subscription: subscription(), language: "en" } });
    expect((await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: other.id, body: { tableId: "T2" } })).status).toBe(200);
    await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(1));
  });

  it("the same without a table: the guest is alerted once, and a repeat tap adds nothing", async () => {
    const spot = await r.open();
    const guest = await r.join(spot.slug, "No Table", 2);
    await r.call("POST alert", spot.slug, { id: guest.id, body: { subscription: subscription(), language: "en" } });
    sendNotification.mockClear();
    const lost = loseFirst((body) => body.includes('\\"status\\":\\"notified\\"'));
    for (let tap = 0; tap < 2; tap++) await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: {} });
    expect(lost()).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it.each(["claimedBy", '["del"'])("a lost answer while taking the alert address (%s) still sends one alert", async (part) => {
    const spot = await r.open();
    const guest = await r.join(spot.slug, "Claimed", 2);
    await r.call("POST alert", spot.slug, { id: guest.id, body: { subscription: subscription(), language: "en" } });
    sendNotification.mockClear();
    const lost = loseFirst((body) => body.includes(part));
    expect((await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: {} })).status).toBe(200);
    await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(1), 5000);
    expect(lost()).toBe(1);
  });

  it("an alert address that is taken but can't be deleted still expires by itself", async () => {
    const spot = await r.open();
    const guest = await r.join(spot.slug, "Not Deleted", 2);
    await r.call("POST alert", spot.slug, { id: guest.id, body: { subscription: subscription(), language: "en" } });
    sendNotification.mockClear();
    const saved = () => [...db.raw.values].find(([key]) => key.includes("push") && key.includes(guest.id))?.[1];
    const due = saved()?.expiresAt;
    expect(due).toBeGreaterThan(Date.now());
    db.onRequest = (commands) => (text(commands).includes('["del"') ? "refuse" : "ok");
    await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: {} });
    await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(1), 5000);
    expect(saved()?.value).toContain("claimedBy");
    expect(saved()?.expiresAt).toBe(due);
  });

  it("two hosts tapping Notify at once, with or without a table, alert the guest once", async () => {
    const spot = await r.open();
    for (const body of [{}, { tableId: "T1" }]) {
      for (let round = 0; round < 10; round++) {
        const guest = await r.join(spot.slug, "Twice", 2);
        await r.call("POST alert", spot.slug, { id: guest.id, body: { subscription: subscription(), language: "en" } });
        sendNotification.mockClear();
        await Promise.all([1, 2].map(() => r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body })));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(sendNotification).toHaveBeenCalledTimes(1);
        await r.call("POST leave", spot.slug, { id: guest.id });
      }
    }
  });

  it("a seat whose answer is lost is saved once, and the host is told it worked, also on a second tap", async () => {
    const spot = await r.open();
    const guest = await r.join(spot.slug, "Seated Once", 2);
    const lost = loseFirst((body) => body.includes('\\"status\\":\\"seated\\"'));
    const seat = await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } });
    expect(lost()).toBe(1);
    expect(seat.status).toBe(200);
    const again = (tableId: string) => r.call("POST seat", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId } });
    expect((await again("T1")).status).toBe(200);
    expect((await again("T2")).status).toBe(409); // sitting at T1: a real clash is still an error
    const { parties, tables } = await hostView(spot);
    expect(parties).toHaveLength(0);
    expect(tables.filter((t) => t.partyId === guest.id).map((t) => t.id)).toEqual(["T1"]);
  });
});

// The server is killed: nothing after the k-th save of a request happens.
describe("the server dies between two saves", () => {
  const isSave = (body: string) => /"(set|SET|zadd|ZADD|del|DEL|zrem|ZREM)"/.test(body) || body.includes("'GET', KEYS[1]");
  const dieAfter = (saves: number, match: (body: string) => boolean = isSave) => {
    let seen = 0;
    db.onRequest = (commands) => (match(text(commands)) && ++seen > saves ? "refuse" : seen > saves ? "refuse" : "ok");
  };

  it("during a join, then the same phone taps again with the same try: one spot, and it is in line", async () => {
    const spot = await r.open();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await hostView(spot);
    const body = { name: "Once Only", size: 2, tryId: "0123456789abcdef0123456789abcdef" };
    dieAfter(1);
    expect((await r.call("POST join", spot.slug, { body })).status).toBe(500);
    db.onRequest = () => "ok";
    const first = await r.call("POST join", spot.slug, { body });
    expect(first.status).toBe(201);
    const { party } = await first.json();
    const twice = await Promise.all([1, 2].map(async () => (await (await r.call("POST join", spot.slug, { body: { ...body, size: 3 } })).json()).party));
    expect(twice.map((p) => p.id)).toEqual([party.id, party.id]);
    const { parties } = await hostView(spot);
    expect(parties.map((p) => [p.id, p.size])).toEqual([[party.id, 3]]);
    // The same try at another restaurant is another party.
    const other = await r.open();
    expect((await (await r.call("POST join", other.slug, { body })).json()).party.id).not.toBe(party.id);
  });

  it("a lost answer, then somebody else's name with the same try: both are in line, also when the first is already seated", async () => {
    const spot = await r.open();
    const add = async (name: string, size: number, tryId: string) =>
      (await (await r.call("POST walk-ins", spot.slug, { pin: spot.pins.host, body: { name, size, tryId } })).json()).party as { id: string; name: string };
    const sam = await add("Sam", 2, "a".repeat(32));
    expect((await add("Lee", 4, "a".repeat(32))).name).toBe("Lee");
    expect((await hostView(spot)).parties.map((p) => [p.name, p.size])).toEqual([["Sam", 2], ["Lee", 4]]);
    await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: sam.id, body: { tableId: "T1" } });
    expect((await add("Kim", 3, "a".repeat(32))).name).toBe("Kim");
    expect((await hostView(spot)).parties.map((p) => p.name)).toEqual(["Lee", "Kim"]);
    // Only capitals or spaces differ: still the same party.
    expect((await add(" kim ", 3, "a".repeat(32))).id).toBe((await add("Kim", 3, "a".repeat(32))).id);
  });

  it("during a join: the guest gets no spot and isn't in line, and joining again works once", async () => {
    const spot = await r.open();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await hostView(spot); // the first look saves the starting floor, which would count as a save
    dieAfter(1);
    expect((await r.call("POST join", spot.slug, { body: { name: "Half Joined", size: 2 } })).status).toBe(500);
    db.onRequest = () => "ok";
    expect((await hostView(spot)).parties).toHaveLength(0);
    // Left behind: a record nobody can reach or clear.
    expect([...db.raw.values.values()].filter((v) => v.value.includes("Half Joined"))).toHaveLength(1);
    await r.join(spot.slug, "Half Joined", 2);
    expect((await hostView(spot)).parties).toHaveLength(1);
  });

  it("during a notify: nobody is called, and the host can call them again straight away", async () => {
    const spot = await r.open();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const guest = await r.join(spot.slug, "Half Called", 2);
    dieAfter(1);
    expect((await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } })).status).toBe(500);
    db.onRequest = () => "ok";
    expect((await hostView(spot)).parties[0]).toMatchObject({ status: "waiting", notifiedAt: null });
    expect((await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } })).status).toBe(200);
  });

  it("during a seat: the table is taken and the party still in line, until the host seats them again", async () => {
    const spot = await r.open();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const guest = await r.join(spot.slug, "Half Seated", 2);
    dieAfter(1);
    expect((await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } })).status).toBe(500);
    db.onRequest = () => "ok";
    const half = await hostView(spot);
    expect(half.parties[0].status).toBe("waiting");
    expect(half.tables[0]).toMatchObject({ status: "occupied", partyId: guest.id });
    // The way out: same party, same table.
    expect((await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } })).status).toBe(200);
    expect((await hostView(spot)).parties).toHaveLength(0);
  });

  it("if the host picks another table after that, the first one is free again within 30 seconds", async () => {
    const spot = await r.open();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const guest = await r.join(spot.slug, "Two Tables", 2);
    dieAfter(1);
    await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } });
    db.onRequest = () => "ok";
    expect((await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T2" } })).status).toBe(200);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 31_000 });
    const { tables } = await hostView(spot);
    vi.useRealTimers();
    expect(tables.filter((t) => t.partyId === guest.id).map((t) => t.id)).toEqual(["T2"]);
    expect(tables[0].status).toBe("available");
  });
});
