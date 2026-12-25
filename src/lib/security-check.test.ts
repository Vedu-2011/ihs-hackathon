// Security read of Dec 23, 2026, done AFTER the main test in docs/TESTING.md. Findings and fixes: docs/SECURITY-CHECK.md.
//
// Tests named "TODAY:" prove a gap that is still open: they pass because the gap is there. When a fix goes in,
// its test fails, and the line marked FLIP is what to change. Tests named "HOLDS:" are attacks that don't work.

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
  it("TODAY: one stranger, from anywhere, makes the quoted wait useless in one go", async () => {
    const spot = await busyRoom();
    const before = await waitFor(spot, 2);
    const attacker = r.freshIp(); // not the restaurant's Wi-Fi: nothing checks where a join comes from
    const answers = [];
    for (let i = 0; i < 70; i++) answers.push((await r.call("POST join", spot.slug, { ip: attacker, body: { name: `Ana ${i}`, size: 2 } })).status);
    const after = await waitFor(spot, 2);
    measured("fake joins, quote for 2 before and after", { before, after, accepted: answers.filter((s) => s === 201).length });
    expect(answers.filter((s) => s === 201)).toHaveLength(60); // FLIP: a fix should let far fewer in
    expect(after.mid).toBeGreaterThan(before.mid * 5);

    later(16); // the window is over, so the same address gets 60 more
    expect((await r.call("POST join", spot.slug, { ip: attacker, body: { name: "Again", size: 2 } })).status).toBe(201);
    // Nothing on the host's screen tells the fakes from the guests.
    const { parties } = await hostView(spot);
    expect(parties).toHaveLength(64);
    expect(Object.keys(parties[0]).sort()).toEqual(Object.keys(parties[63]).sort());
  });

  it("TODAY: in an empty room, a few made-up parties stop the next guest from being told a table is free", async () => {
    const spot = await r.open();
    expect(await waitFor(spot, 2)).toMatchObject({ tableFree: true });
    const attacker = r.freshIp();
    for (let i = 0; i < 10; i++) await r.join(spot.slug, `Fake ${i}`, 2, attacker);
    const after = await waitFor(spot, 2);
    measured("empty room, 10 fakes, quote for 2", after);
    expect(after.tableFree).toBeUndefined(); // FLIP
  });

  it("TODAY: the host's own suggestions point at the made-up parties first when they joined first", async () => {
    const { tableSuggestions } = await import("./tables");
    const spot = await r.open();
    const attacker = r.freshIp();
    for (let i = 0; i < 10; i++) await r.join(spot.slug, `Fake ${i}`, 4, attacker);
    later(1);
    await r.join(spot.slug, "Real Guest", 4);
    const { parties, tables } = await hostView(spot);
    const names = tableSuggestions(tables, parties).map((s) => s.party?.name);
    expect(names).toHaveLength(10);
    expect(names).not.toContain("Real Guest"); // FLIP
  });
});

describe("PINs", () => {
  it("TODAY: wrong PINs are only counted per address, so many addresses get many times the guesses", async () => {
    const spot = await r.open();
    const guesses = wrongPins(spot, 100);
    let checked = 0;
    for (let i = 0; i < guesses.length; i += 10) {
      const ip = r.freshIp();
      const answers = await Promise.all(guesses.slice(i, i + 10).map((pin) => r.call("GET session", spot.slug, { pin, ip })));
      checked += answers.filter((a) => a.status === 401).length;
    }
    expect(checked).toBe(100); // FLIP: a per-restaurant total should stop this well before 100
    const daily = (addresses: number) => 1 - (1 - 3e-6) ** (addresses * 10 * 96);
    measured("chance a day of hitting one of the three PINs, by addresses used", { 1: daily(1), 100: daily(100), 1000: daily(1000) });
  });

  it("TODAY: anyone on the restaurant's Wi-Fi can keep a new or signed-out tablet locked", async () => {
    const spot = await r.open();
    const wifi = r.freshIp();
    const signIn = () => r.call("GET session", spot.slug, { pin: spot.pins.host, ip: wifi });
    const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0];
    for (const pin of wrongPins(spot, 11)) await r.call("GET session", spot.slug, { pin, ip: wifi });
    expect((await signIn()).status).toBe(429); // FLIP: the right PIN on a new tablet
    // The tablet that signed in today carries on...
    expect((await r.call("GET queue", spot.slug, { pin: spot.pins.host, ip: wifi, cookie })).status).toBe(200);
    // ...but not once its 16 hours are up (left on overnight), if someone does it again.
    later(16 * 60 + 1);
    for (const pin of wrongPins(spot, 11)) await r.call("GET session", spot.slug, { pin, ip: wifi });
    expect((await r.call("GET queue", spot.slug, { pin: spot.pins.host, ip: wifi, cookie })).status).toBe(429);
  });

  it("TODAY: a PIN that got out can't be changed", async () => {
    const spot = await r.open();
    const settings = await (await r.call("GET settings", spot.slug, { pin: spot.pins.owner })).json();
    const saved = await r.call("POST settings", spot.slug, {
      pin: spot.pins.owner,
      body: { ...settings, pins: { staff: "000001", host: "000002", owner: "000003" } },
    });
    expect(saved.status).toBe(200);
    expect((await r.call("GET queue", spot.slug, { pin: spot.pins.host })).status).toBe(200); // FLIP: old PIN
    expect((await r.call("GET queue", spot.slug, { pin: "000002" })).status).toBe(401);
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

  it("TODAY: names typed into the demo can be read by anyone with the printed PIN", async () => {
    await r.join("demo", "Typed Name", 2);
    const answer = await r.call("GET queue", "demo", { pin: "713206" });
    expect(await answer.text()).toContain("Typed Name"); // FLIP
  });
});

describe("guest links", () => {
  it("a guest link is one of about 853 billion: safe at ordinary speeds, not against a flood nobody stops", async () => {
    const ids = new Set<string>();
    for (let place = 0; place < 4; place++) {
      const spot = await r.open();
      for (let i = 0; i < 10; i++) ids.add((await r.join(spot.slug, "Guest", 2)).id);
    }
    expect(ids.size).toBe(40);
    for (const id of ids) expect(id).toMatch(/^[a-hj-kmnp-z2-9]{8}$/);
    const links = 31 ** 8;
    // Average time to hit any one of 200 people in line at one restaurant. Nothing slows the guesses (next test).
    const years = (perSecond: number) => links / 200 / perSecond / (365 * 86_400);
    measured("years to hit one guest link at 1 guess a second", years(1));
    measured("days to hit one guest link at 1,000 guesses a second", years(1000) * 365);
    expect(years(1)).toBeGreaterThan(100);
    expect(years(1000) * 365).toBeLessThan(60); // FLIP with a longer id or a limit on reads
  });

  it("TODAY: nothing limits how often one address may read or change with a guest link", async () => {
    const spot = await r.open();
    const guest = await r.join(spot.slug);
    const settings = await (await r.call("GET settings", spot.slug, { pin: spot.pins.owner })).json();
    const items = [{ itemId: settings.menu[0].id, qty: 1 }];
    const ip = r.freshIp();
    const statuses = new Set<number>();
    for (let i = 0; i < 300; i++) {
      statuses.add((await r.call("GET wait", spot.slug, { ip })).status);
      statuses.add((await r.call("GET party", spot.slug, { ip, id: "aaaaaaaa" })).status);
      statuses.add((await r.call("POST preorder", spot.slug, { ip, id: guest.id, body: { items } })).status);
    }
    expect([...statuses].sort()).toEqual([200, 404]); // FLIP: 429 should show up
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
