// The security checks of Dec 23 and 24, 2026, against the real route handlers. What was found and fixed:
// docs/SECURITY-CHECK.md. Each test here failed before its fix, except the ones named "HOLDS:".

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadRoutes, type Spot } from "../../test-support/routes";
import type { LineEntry, WaitInfo } from "./wait";
import type { TableView } from "./tables";

let r: Awaited<ReturnType<typeof loadRoutes>>;
beforeAll(async () => {
  r = await loadRoutes();
});

const MINUTE = 60_000;
const EVENING = Date.parse("2026-12-18T19:00:00-08:00");
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: EVENING });
});
afterEach(() => {
  vi.useRealTimers();
});
const later = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE);
const measured = (label: string, value: unknown) => console.info(`MEASURED ${label}: ${JSON.stringify(value)}`);

const waitFor = async (spot: Spot, size: number) => {
  const { quoteFor } = await import("./wait");
  const info: WaitInfo = await (await r.call("GET wait", spot.slug)).json();
  return { inLine: info.partiesInLine, ...quoteFor(info, size)! };
};
const hostView = async (spot: Spot): Promise<{ parties: LineEntry[]; tables: TableView[] }> =>
  (await r.call("GET queue", spot.slug, { pin: spot.pins.host })).json();
const wrongPins = (spot: Spot, count: number) =>
  Array.from({ length: count + 3 }, (_, i) => String(100_000 + i)).filter((p) => !Object.values(spot.pins).includes(p)).slice(0, count);

// Ten tables of 4, one party seated every 6 minutes, then three real parties waiting.
async function busyRoom(): Promise<Spot> {
  const spot = await r.open();
  for (let i = 1; i <= 10; i++) {
    const party = await r.join(spot.slug, `Seated ${i}`, 4);
    const seated = await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: party.id, body: { tableId: `T${i}` } });
    expect(seated.status).toBe(200);
    later(6);
  }
  for (const name of ["Real One", "Real Two", "Real Three"]) await r.join(spot.slug, name, 2);
  return spot;
}

describe("made-up parties", () => {
  const joinStatus = async (slug: string, ip: string, name: string) => (await r.call("POST join", slug, { ip, body: { name, size: 2 } })).status;
  const removeMany = (spot: Spot, ids: unknown, pin = spot.pins.host) => r.call("POST remove-parties", spot.slug, { pin, body: { ids } });

  it("the host takes a batch of made-up parties out at once, and the quoted wait is right again", async () => {
    const spot = await busyRoom();
    const before = await waitFor(spot, 2);
    const attacker = r.freshIp();
    const answers = [];
    for (let i = 0; i < 70; i++) answers.push(await joinStatus(spot.slug, attacker, `Ana ${i}`));
    expect(answers.filter((s) => s === 201)).toHaveLength(60);
    expect((await waitFor(spot, 2)).mid).toBeGreaterThan(before.mid * 5);

    const { parties } = await hostView(spot);
    const fakes = parties.filter((p) => p.name.startsWith("Ana ")).map((p) => p.id);
    const answer = await removeMany(spot, fakes);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ removed: 60 });
    expect((await hostView(spot)).parties.map((p) => p.name)).toEqual(["Real One", "Real Two", "Real Three"]);
    expect(await waitFor(spot, 2)).toEqual(before);
  });

  it("an empty room is told a table is free again, and the suggestions go back to the real guest", async () => {
    const { tableSuggestions } = await import("./tables");
    const spot = await r.open();
    const attacker = r.freshIp();
    const fakes = [];
    for (let i = 0; i < 10; i++) fakes.push((await r.join(spot.slug, `Fake ${i}`, 4, attacker)).id);
    later(1);
    const real = await r.join(spot.slug, "Real Guest", 4);
    expect((await waitFor(spot, 2)).tableFree).toBeUndefined();
    expect((await removeMany(spot, fakes)).status).toBe(200);
    const { parties, tables } = await hostView(spot);
    expect(tableSuggestions(tables, parties)[0].party?.id).toBe(real.id);
    expect((await waitFor(spot, 2)).tableFree).toBe(true);
  });

  it("removing a batch: a called party stays, repeats and strangers' ids do nothing, and staff, guests and the demo can't", async () => {
    const spot = await r.open();
    const theirs = await r.open(undefined, "Theirs");
    const [called, waiting] = [await r.join(spot.slug, "Called"), await r.join(spot.slug, "Waiting")];
    const other = await r.join(theirs.slug, "Other Place");
    await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: called.id, body: { tableId: "T1" } });
    expect((await removeMany(spot, [waiting.id], spot.pins.staff)).status).toBe(403);
    expect((await removeMany(spot, [waiting.id], "00000000")).status).toBe(401);
    for (const ids of [undefined, [], "all", [1], ["../x"], Array(201).fill(waiting.id)]) expect((await removeMany(spot, ids)).status).toBe(400);
    expect(await (await removeMany(spot, [called.id, waiting.id, waiting.id, other.id, "aaaaaaaaaaaaaaaa"])).json()).toEqual({ removed: 1 });
    expect((await hostView(spot)).parties.map((p) => p.name)).toEqual(["Called"]);
    expect((await hostView(theirs)).parties.map((p) => p.name)).toEqual(["Other Place"]);

    const judge = await r.join("demo", "Judge");
    expect((await r.call("POST remove-parties", "demo", { pin: "359148", body: { ids: [judge.id] } })).status).toBe(403);
  });

  it("a few busy addresses can't keep out a guest on their own phone, however often they try", async () => {
    const spot = await r.open();
    const answers = [];
    for (let address = 0; address < 5; address++) {
      const ip = r.freshIp();
      for (let i = 0; i < 60; i++) answers.push(await joinStatus(spot.slug, ip, `Fake ${address} ${i}`));
    }
    const got = answers.filter((s) => s === 201).length;
    measured("made-up parties from 5 addresses, 300 tries", got);
    expect(got).toBeLessThan(100);
    for (let i = 0; i < 20; i++) expect(await joinStatus(spot.slug, r.freshIp(), `Real ${i}`)).toBe(201);
  });

  it("many addresses together are stopped after 150 joins in five minutes, until the host clears them or time passes", async () => {
    const spot = await r.open();
    const flood = async () => {
      const answers = [];
      for (let address = 0; address < 50; address++) {
        const ip = r.freshIp();
        for (let i = 0; i < 4; i++) answers.push(await joinStatus(spot.slug, ip, `Fake ${address} ${i}`));
      }
      return answers;
    };
    expect((await flood()).filter((s) => s === 201)).toHaveLength(150);
    const refused = await r.call("POST join", spot.slug, { body: { name: "Real Guest", size: 2 } });
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toContain("ask the host to add you");
    // The host can still add people, and gets the line back in one go.
    expect((await r.call("POST walk-ins", spot.slug, { pin: spot.pins.host, body: { name: "At The Stand", size: 2 } })).status).toBe(201);
    const fakes = (await hostView(spot)).parties.filter((p) => p.name.startsWith("Fake")).map((p) => p.id);
    expect(await (await removeMany(spot, fakes)).json()).toEqual({ removed: 150 });
    await r.join(spot.slug, "Real Guest");

    await flood();
    expect(await joinStatus(spot.slug, r.freshIp(), "Later")).toBe(429);
    later(5.1);
    expect(await joinStatus(spot.slug, r.freshIp(), "Later")).toBe(201);
  });

  it("HOLDS: 40 real guests on one Wi-Fi all join", async () => {
    const spot = await r.open();
    const wifi = r.freshIp();
    for (let i = 0; i < 40; i++) expect(await joinStatus(spot.slug, wifi, `Guest ${i}`)).toBe(201);
  });

  it("a guest the restaurant-wide burst turns away keeps their own join budget", async () => {
    const spot = await r.open();
    const { endJoinBurst } = await import("./access");
    // Fill the restaurant past half its burst from other phones (each sends a few, so each still gets in).
    for (let address = 0; address < 20; address++) {
      const ip = r.freshIp();
      for (let i = 0; i < 4; i++) expect(await joinStatus(spot.slug, ip, `Fake ${address} ${i}`)).toBe(201);
    }
    // One guest taps Join over and over during the burst: the first few get in, the rest are turned away.
    const wifi = r.freshIp();
    const statuses = [];
    for (let i = 0; i < 70; i++) statuses.push(await joinStatus(spot.slug, wifi, `Guest ${i}`));
    expect(statuses).toContain(201); // their first taps joined
    expect(statuses).toContain(429); // the burst turned the rest away
    // When the burst clears, the guest can still join: their refused taps didn't eat their own 60.
    endJoinBurst(spot.slug);
    expect(await joinStatus(spot.slug, wifi, "Finally")).toBe(201);
  });
});

describe("PINs", () => {
  const signInFrom = (spot: Spot, pin: string, ip = r.freshIp(), cookie?: string) => r.call("GET session", spot.slug, { pin, ip, cookie });

  it("wrong PINs add up for the whole restaurant, so many addresses don't get many times the guesses", async () => {
    const spot = await r.open();
    const { MAX_WRONG_SHORT_PINS, MAX_WRONG_LONG_PINS } = await import("./access");
    const guess = async (guesses: string[]) => {
      let checked = 0;
      for (let i = 0; i < guesses.length; i += 10) {
        const ip = r.freshIp();
        const answers = await Promise.all(guesses.slice(i, i + 10).map((pin) => signInFrom(spot, pin, ip)));
        checked += answers.filter((a) => a.status === 401).length;
      }
      return checked;
    };
    expect(await guess(wrongPins(spot, 100))).toBe(MAX_WRONG_SHORT_PINS);
    // Guesses of the old, shorter kind never lock a restaurant whose PINs have 8 digits, or count towards it.
    expect((await signInFrom(spot, spot.pins.host)).status).toBe(200);
    const { readCount, storeKey } = await import("./store");
    expect(await readCount(storeKey("pinfail-all", spot.slug, "long"))).toBe(0);
    measured("chance a day of hitting one of three PINs, from any number of addresses", {
      "6 digits": 1 - (1 - 3e-6) ** (MAX_WRONG_SHORT_PINS * 24),
      "8 digits": 1 - (1 - 3e-8) ** (MAX_WRONG_LONG_PINS * 24),
    });
  });

  it("8-digit guesses have a total too, a right PIN never counts, and a signed-in device carries on past it", async () => {
    const spot = await r.open();
    const access = await import("./access");
    const { increment, storeKey } = await import("./store");
    const total = storeKey("pinfail-all", spot.slug, "long");
    const cookie = (await signInFrom(spot, spot.pins.host)).headers.get("set-cookie")!.split(";")[0];
    for (let i = 0; i < 20; i++) expect((await signInFrom(spot, spot.pins.host)).status).toBe(200);
    expect(await increment(total, access.PIN_TOTAL_WINDOW_SECONDS)).toBe(1); // the 21 right ones left nothing behind
    for (let i = 1; i < access.MAX_WRONG_LONG_PINS; i++) await increment(total, access.PIN_TOTAL_WINDOW_SECONDS);
    expect((await signInFrom(spot, "00000000")).status).toBe(429);
    expect((await signInFrom(spot, spot.pins.host, undefined, cookie)).status).toBe(200);
    later(61);
    expect((await signInFrom(spot, spot.pins.host)).status).toBe(200);
  });

  it("a tablet on a Wi-Fi somebody locked signs in once elsewhere, then works there, for 30 days", async () => {
    const spot = await r.open();
    const wifi = r.freshIp();
    const lock = async () => {
      for (const pin of wrongPins(spot, 11)) await signInFrom(spot, pin, wifi);
    };
    await lock();
    const locked = await signInFrom(spot, spot.pins.host, wifi);
    expect(locked.status).toBe(429);
    expect((await locked.json()).error).toContain("sign in once on mobile data");
    const cookie = (await signInFrom(spot, spot.pins.host)).headers.get("set-cookie")!.split(";")[0];
    const onWifi = async () => (await r.call("GET queue", spot.slug, { pin: spot.pins.host, ip: wifi, cookie })).status;
    expect(await onWifi()).toBe(200);
    // The next evening, and a month of evenings, with somebody locking the Wi-Fi again each time.
    for (const days of [1, 28]) {
      later(days * 24 * 60);
      await lock();
      expect(await onWifi()).toBe(200);
    }
    later(2 * 24 * 60);
    await lock();
    expect(await onWifi()).toBe(429);
  });

  it("the owner swaps a PIN that got out: the old one stops at once, everywhere, and the new one works", async () => {
    const spot = await r.open();
    const newPin = (role: unknown, pin = spot.pins.owner) => r.call("POST pins", spot.slug, { pin, body: { role } });
    const thief = (await signInFrom(spot, spot.pins.host)).headers.get("set-cookie")!.split(";")[0];

    const changed = await newPin("host");
    expect(changed.status).toBe(200);
    expect(changed.headers.get("cache-control")).toBe("no-store");
    const { pin } = await changed.json();
    expect(pin).toMatch(/^\d{8}$/);
    expect(Object.values(spot.pins)).not.toContain(pin);
    expect((await r.call("GET queue", spot.slug, { pin: spot.pins.host })).status).toBe(401);
    expect((await r.call("GET queue", spot.slug, { pin: spot.pins.host, cookie: thief })).status).toBe(401);
    expect((await r.call("GET queue", spot.slug, { pin })).status).toBe(200);
    expect((await signInFrom(spot, spot.pins.staff)).status).toBe(200); // the other two stay

    const owner = await newPin("owner");
    const cookie = owner.headers.get("set-cookie")!.split(";")[0];
    const next = (await owner.json()).pin;
    expect((await r.call("GET settings", spot.slug, { pin: spot.pins.owner })).status).toBe(401);
    // This device is remembered with the new PIN, also on a Wi-Fi that is locked.
    const wifi = r.freshIp();
    for (const guess of wrongPins(spot, 11)) await signInFrom(spot, guess, wifi);
    expect((await r.call("GET settings", spot.slug, { pin: next, ip: wifi, cookie })).status).toBe(200);
    // Settings still can't set PINs by hand.
    const settings = await (await r.call("GET settings", spot.slug, { pin: next })).json();
    await r.call("POST settings", spot.slug, { pin: next, body: { ...settings, pins: { host: "000002" } } });
    expect((await r.call("GET queue", spot.slug, { pin: "000002" })).status).toBe(401);
  });

  it("only the owner changes PINs, never the demo's, and not without end", async () => {
    const spot = await r.open();
    const ask = (slug: string, pin: string, role: unknown = "staff") => r.call("POST pins", slug, { pin, body: { role } });
    expect((await ask(spot.slug, spot.pins.host)).status).toBe(403);
    expect((await ask(spot.slug, spot.pins.staff)).status).toBe(403);
    expect((await ask(spot.slug, "11111111")).status).toBe(401);
    for (const role of [null, "admin", ["host"], "__proto__"]) expect((await ask(spot.slug, spot.pins.owner, role)).status).toBe(400);
    expect((await signInFrom(spot, spot.pins.staff)).status).toBe(200);
    expect((await ask("demo", "359148")).status).toBe(403);
    for (const pin of ["359148", "713206", "482915"]) expect((await r.call("GET session", "demo", { pin })).status).toBe(200);
    for (let i = 0; i < 10; i++) expect((await ask(spot.slug, spot.pins.owner)).status).toBe(200);
    expect((await ask(spot.slug, spot.pins.owner)).status).toBe(429);
  });

  it("one home's block of IPv6 addresses counts as one visitor, and so does IPv4 written the IPv6 way", async () => {
    const { clientIp } = await import("./access");
    const of = (ip: string) => clientIp(new Request("http://localhost", { headers: { "x-real-ip": ip } }));
    expect(of("2001:db8:1:2:aaaa::1")).toBe(of("2001:0db8:0001:0002:ffff:1:2:3"));
    expect(of("2001:db8:1:2::1")).not.toBe(of("2001:db8:1:3::1"));
    expect(of("::ffff:10.1.2.3")).toBe("10.1.2.3");
    expect(of("10.1.2.3")).toBe("10.1.2.3");
    expect(of("made up")).toBe("unknown");
    const spot = await r.open();
    const answers = [];
    for (let i = 0; i < 15; i++) answers.push((await signInFrom(spot, wrongPins(spot, 15)[i], `2001:db8:5:6::${i + 1}`)).status);
    expect(answers.filter((s) => s === 401)).toHaveLength(10);
  });

  it("HOLDS: another restaurant's PIN, cookie or party link opens nothing here", async () => {
    const mine = await r.open(undefined, "Mine");
    const theirs = await r.open(undefined, "Theirs");
    const guest = await r.join(theirs.slug, "Private Name", 2);
    const cookie = (await r.call("GET session", mine.slug, { pin: mine.pins.owner })).headers.get("set-cookie")!.split(";")[0];
    const forged = cookie.replace(mine.slug, theirs.slug);
    const locked = ["GET session", "GET queue", "GET tables", "GET settings", "POST settings", "POST notify", "POST seat", "POST table"];
    const pins = Object.values(mine.pins).filter((p) => !Object.values(theirs.pins).includes(p));
    for (const route of locked) {
      for (const pin of pins) {
        const answer = await r.call(route, theirs.slug, { pin, cookie: forged, id: guest.id, tableId: "T1", body: { action: "clean" } });
        expect([route, answer.status]).toEqual([route, 401]);
        expect(await answer.text()).not.toContain("Private Name");
      }
    }
    // Their guest's id through my restaurant, with my own right PIN.
    for (const route of ["GET party", "POST leave", "POST preorder", "POST notify", "POST seat"]) {
      const answer = await r.call(route, mine.slug, { pin: mine.pins.owner, id: guest.id, body: { items: [], tableId: "T1" } });
      expect([route, answer.status]).toEqual([route, 404]);
    }
    expect((await (await r.call("GET party", theirs.slug, { id: guest.id })).json()).party.status).toBe("waiting");
  });
});

describe("the public demo", () => {
  it("Reset demo by any visitor leaves a judge who just joined in line", async () => {
    const judge = await r.join("demo", "Judge", 2);
    expect((await r.call("GET party", "demo", { id: judge.id })).status).toBe(200);
    // This PIN is printed on the sign-in screen.
    expect((await r.call("POST reset", "demo", { pin: "359148" })).status).toBe(200);
    expect((await r.call("GET party", "demo", { id: judge.id })).status).toBe(200);
  });

  it("a name typed into the demo is gone a day later", async () => {
    const guest = await r.join("demo", "Typed Name", 2);
    const seen = async () => (await r.call("GET queue", "demo", { pin: "713206" })).text();
    expect(await seen()).toContain("Typed Name"); // everybody has the demo's PINs: /privacy says so
    later(24 * 60 + 1);
    expect(await seen()).not.toContain("Typed Name");
    expect((await r.call("GET party", "demo", { id: guest.id })).status).toBe(404);
  });
});

describe("guest links", () => {
  it("a guest link can't be guessed", async () => {
    const ids = new Set<string>();
    for (let place = 0; place < 4; place++) {
      const spot = await r.open();
      for (let i = 0; i < 10; i++) ids.add((await r.join(spot.slug, "Guest", 2)).id);
    }
    expect(ids.size).toBe(40);
    for (const id of ids) expect(id).toMatch(/^[a-hj-kmnp-z2-9]{16}$/);
    // Average time to hit any one of 200 people in line, at a million guesses a second.
    const years = 31 ** 16 / 200 / 1e6 / (365 * 86_400);
    measured("years to hit one guest link at 1,000,000 guesses a second", years);
    expect(years).toBeGreaterThan(100_000);
  });

  it("one address can't read without end, and one party can't be changed without end", async () => {
    const limits = await import("./request-limits");
    const spot = await r.open();
    const guest = await r.join(spot.slug);
    const settings = await (await r.call("GET settings", spot.slug, { pin: spot.pins.owner })).json();
    const body = { items: [{ itemId: settings.menu[0].id, qty: 1 }] };
    const changes = [];
    for (let i = 0; i < limits.MAX_CHANGES_PER_PARTY + 5; i++) changes.push((await r.call("POST preorder", spot.slug, { id: guest.id, body })).status);
    expect(changes.filter((s) => s === 429)).toHaveLength(5);

    const ip = r.freshIp();
    const read = async () => (await r.call("GET party", spot.slug, { ip, id: "aaaaaaaa" })).status;
    for (let i = 0; i < limits.MAX_GUEST_REQUESTS_PER_MINUTE; i++) await read();
    expect(await read()).toBe(429);
    expect((await r.call("GET wait", spot.slug, { ip })).status).toBe(429);
    // The host stand on the same Wi-Fi, and guests anywhere else, don't notice.
    expect((await r.call("GET queue", spot.slug, { ip, pin: spot.pins.host })).status).toBe(200);
    expect((await r.call("GET wait", spot.slug)).status).toBe(200);
    later(1.1);
    expect((await r.call("GET wait", spot.slug, { ip })).status).toBe(200);
    // Counts that are over are forgotten, so an address isn't kept longer than /privacy says.
    const other = r.freshIp();
    later(1.1);
    await r.call("GET wait", spot.slug, { ip: other });
    expect(limits.countsKept().filter((key) => key.endsWith(`:${ip}`))).toEqual([]);
    expect(limits.countsKept().filter((key) => key.endsWith(`:${other}`))).toHaveLength(1);
  });

  it("a body far bigger than any form is refused", async () => {
    const spot = await r.open();
    const name = "x".repeat(70_000);
    const { readBody } = await import("./read-body");
    expect((await r.call("POST join", spot.slug, { body: { name: "Ana", size: 2, extra: name } })).status).toBe(400);
    const post = (body: string) => new Request("http://localhost", { method: "POST", body });
    await expect(readBody(post(JSON.stringify({ name })))).rejects.toThrow("too big");
    await expect(readBody(post("not json"))).rejects.toThrow();
    expect(await readBody(post('{"name":"Ana"}'))).toEqual({ name: "Ana" });
  });

  it("a staff PIN never gets a guest's private link id, so it can't take a called party out of line", async () => {
    const spot = await r.open();
    const guest = await r.join(spot.slug);
    const waiting = await r.join(spot.slug, "Seated Sam");
    await r.call("POST notify", spot.slug, { pin: spot.pins.host, id: guest.id, body: { tableId: "T1" } });
    await r.call("POST seat", spot.slug, { pin: spot.pins.host, id: waiting.id, body: { tableId: "T2" } });
    const seen = async (pin: string) => (await r.call("GET tables", spot.slug, { pin })).text();
    const staff = await seen(spot.pins.staff);
    expect(staff).toContain('"name":"Ana"'); // still says who the table is held for
    expect(staff).not.toContain(guest.id);
    expect(staff).not.toContain(waiting.id);
    expect(await seen(spot.pins.host)).toContain(guest.id);
    const cleared = await r.call("POST table", spot.slug, { pin: spot.pins.staff, tableId: "T2", body: { action: "guests-left" } });
    expect(await cleared.text()).not.toContain(waiting.id);
  });
});
