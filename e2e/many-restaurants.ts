// SIMULATED load: many made-up restaurants working at the same moment, to prove nothing from one ever
// shows up in another. Every name, dish and push address carries its restaurant's own marker, and every
// single answer is searched for any other restaurant's marker (and for things no answer may hold).
// Runs two ways: straight on the route handlers (src/lib/many-restaurants.test.ts, where the push that
// goes out can be read) and over HTTP on a production build (e2e/many-restaurants.spec.ts).

import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";

export type Call = { method?: "GET" | "POST"; path: string; pin?: string; ip: string; body?: unknown };
export type Answer = { status: number; text: string };
export type Send = (call: Call) => Promise<Answer>;

type Pins = { staff: string; host: string; owner: string };
type Guest = { id: string; name: string };
export type Spot = { index: number; mark: string; ip: string; name: string; slug: string; pins: Pins; tables: number; dish: string; guests: Guest[] };

const phoneKey = createECDH("prime256v1").generateKeys("base64url");
const markOf = (i: number) => `q${String(i).padStart(3, "0")}z`;
// Nothing the server ever answers may hold these: a PIN hash, or a push address and its keys.
const NEVER = [/scrypt\$/, /fcm\.googleapis/, /p256dh/, /"auth"/, new RegExp(phoneKey)];

export type Totals = {
  restaurants: number;
  guests: number;
  requests: number;
  answersSearched: number;
  wrongPinTries: number;
  crossGuestTries: number;
  crossActionTries: number;
};

export async function runManyRestaurants(send: Send, count: number, guestsEach: number, tag: string, pinSteps = [1, 7, 23]): Promise<{ spots: Spot[]; totals: Totals }> {
  const totals: Totals = { restaurants: count, guests: count * guestsEach, requests: 0, answersSearched: 0, wrongPinTries: 0, crossGuestTries: 0, crossActionTries: 0 };
  const everyMark = Array.from({ length: count }, (_, i) => markOf(i));
  const everyPin = new Map<string, number>();

  // Sends one request made on behalf of restaurant `owner`, then searches the answer.
  async function ask(owner: number, call: Call, holdsPins = false): Promise<Answer> {
    totals.requests++;
    const answer = await send(call);
    assert.ok(answer.status < 500, `${call.path} answered ${answer.status}: ${answer.text.slice(0, 200)}`);
    for (const mark of answer.text.match(/q\d{3}z/g) ?? []) {
      assert.equal(mark, everyMark[owner], `${call.path} (${everyMark[owner]}) shows ${mark}`);
    }
    for (const pattern of NEVER) assert.doesNotMatch(answer.text, pattern, `${call.path} leaks ${pattern}`);
    if (!holdsPins) for (const pin of answer.text.match(/"\d{6,8}"/g) ?? []) assert.ok(!everyPin.has(pin.slice(1, -1)), `${call.path} shows a PIN`);
    totals.answersSearched++;
    return answer;
  }
  const json = (answer: Answer) => JSON.parse(answer.text);
  const ok = (answer: Answer, status = 200) => {
    assert.equal(answer.status, status, answer.text.slice(0, 300));
    return json(answer);
  };

  // 1. Everyone opens at once. Every fifth one has the same name, so the race for a free link is tested too.
  const spots = await Promise.all(
    everyMark.map(async (mark, index): Promise<Spot> => {
      const ip = `10.50.${index}.1`;
      const sameName = index % 5 === 0;
      const name = sameName ? `Harbor Test Kitchen ${tag}` : `Test Kitchen ${mark} ${tag}`;
      const dish = `Dish ${mark}`;
      const tables = 2 + (index % 5);
      const made = ok(
        await ask(index, {
          method: "POST", path: "/api/restaurants", ip,
          body: { name, avgCheckPerPerson: 20 + index, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: tables }], menu: [{ name: dish, price: 5 + index, group: "Drinks" }] },
        }, true),
        201,
      );
      return { index, mark, ip, name, slug: made.slug, pins: made.pins, tables, dish, guests: [] };
    }),
  );
  assert.equal(new Set(spots.map((s) => s.slug)).size, count, "every restaurant has its own link");
  for (const spot of spots) for (const pin of Object.values(spot.pins)) everyPin.set(pin, spot.index);

  // 2. All guests of all restaurants join together, order the house dish and turn the alert on.
  const dishIds = await Promise.all(
    spots.map(async (spot) => ok(await ask(spot.index, { path: `/api/r/${spot.slug}/settings`, pin: spot.pins.owner, ip: spot.ip })).menu[0].id as string),
  );
  await Promise.all(
    Array.from({ length: guestsEach }, (_, g) =>
      spots.map(async (spot) => {
        const ip = `10.60.${spot.index}.${g + 1}`;
        const base = `/api/r/${spot.slug}/parties`;
        const name = `Guest ${g} ${spot.mark}`;
        const { party } = ok(await ask(spot.index, { method: "POST", path: base, ip, body: { name, size: 1 + (g % 4) } }), 201);
        spot.guests.push({ id: party.id, name });
        ok(await ask(spot.index, { method: "POST", path: `${base}/${party.id}/preorder`, ip, body: { items: [{ itemId: dishIds[spot.index], qty: 1 }] } }));
        const subscription = {
          endpoint: `https://fcm.googleapis.com/fcm/send/${spot.mark}-${party.id}`,
          keys: { p256dh: phoneKey, auth: randomBytes(16).toString("base64url") },
        };
        ok(await ask(spot.index, { method: "POST", path: `${base}/${party.id}/alert`, ip, body: { subscription, language: "en" } }));
      }),
    ).flat(),
  );
  const everyId = spots.flatMap((s) => s.guests.map((g) => g.id));
  assert.equal(new Set(everyId).size, totals.guests, "every guest has their own link");

  // 3. Each restaurant sees exactly its own guests, menu, tables and numbers.
  await Promise.all(
    spots.map(async (spot) => {
      const get = async (path: string, pin?: string) => ok(await ask(spot.index, { path: `/api/r/${spot.slug}/${path}`, pin, ip: spot.ip }));
      const [queue, tables, settings, insights, wait] = await Promise.all([
        get("queue", spot.pins.host), get("tables", spot.pins.staff), get("settings", spot.pins.owner), get("insights", spot.pins.owner), get("wait"),
      ]);
      assert.deepEqual(queue.parties.map((p: Guest) => p.id).sort(), spot.guests.map((g) => g.id).sort());
      assert.ok(queue.parties.every((p: { restaurantSlug: string; order: { lines: { name: string }[] } }) => p.restaurantSlug === spot.slug && p.order.lines[0].name === spot.dish));
      assert.equal(queue.tables.length, spot.tables);
      assert.equal(tables.tables.length, spot.tables);
      assert.equal(settings.name, spot.name);
      assert.equal(settings.avgCheckPerPerson, 20 + spot.index);
      assert.deepEqual(settings.menu.map((m: { name: string }) => m.name), [spot.dish]);
      assert.equal(insights.includeSample, false);
      assert.equal(insights.insights.parties, guestsEach);
      assert.equal(wait.partiesInLine, guestsEach);
      for (const guest of spot.guests) {
        const own = await get(`parties/${guest.id}`);
        assert.equal(own.party.name, guest.name);
        for (const other of spot.guests) if (other.id !== guest.id) assert.ok(!JSON.stringify(own).includes(other.name), "a guest sees another guest");
      }
    }),
  );

  // 4. Every PIN is tried at other restaurants (`pinSteps` places further on) and on the demo. (Two restaurants could draw the
  //    same random PIN by chance; those tries are skipped, because there the PIN is right.)
  await Promise.all(
    spots.map(async (spot) => {
      let tries = 0;
      for (const step of pinSteps) {
        const other = spots[(spot.index + step) % count];
        if (other === spot) continue;
        for (const pin of Object.values(spot.pins)) {
          if (Object.values(other.pins).includes(pin)) continue;
          tries++;
          const answer = await ask(other.index, { path: `/api/r/${other.slug}/queue`, pin, ip: `10.70.${spot.index}.${step}` });
          assert.equal(answer.status, 401);
        }
      }
      for (const pin of Object.values(spot.pins)) {
        tries++;
        assert.equal((await ask(spot.index, { path: "/api/r/demo/session", pin, ip: `10.70.${spot.index}.99` })).status, 401);
      }
      totals.wrongPinTries += tries;
    }),
  );

  // 5. Every guest's id is opened at every other restaurant.
  await Promise.all(
    spots.map(async (spot) => {
      for (const other of spots) {
        if (other === spot) continue;
        for (const guest of spot.guests) {
          totals.crossGuestTries++;
          assert.equal((await ask(other.index, { path: `/api/r/${other.slug}/parties/${guest.id}`, ip: spot.ip })).status, 404);
        }
      }
    }),
  );

  // 6. A host with their own right PIN, and a guest with no PIN, try to change the next restaurant's guest.
  await Promise.all(
    spots.map(async (spot) => {
      const other = spots[(spot.index + 1) % count];
      const victim = other.guests[0];
      const base = `/api/r/${spot.slug}/parties/${victim.id}`;
      const before = (await ask(other.index, { path: `/api/r/${other.slug}/parties/${victim.id}`, ip: other.ip })).text;
      const actions: [string, unknown, string | undefined][] = [
        ["notify", { tableId: "T1" }, spot.pins.host], ["notify", {}, spot.pins.host], ["seat", { tableId: "T1" }, spot.pins.host], ["seat", {}, spot.pins.host],
        ["remove", {}, spot.pins.host], ["no-show", {}, spot.pins.host], ["leave", {}, undefined], ["preorder", { items: [] }, undefined],
        ["alert", { subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/stolen", keys: { p256dh: phoneKey, auth: randomBytes(16).toString("base64url") } } }, undefined],
      ];
      for (const [action, body, pin] of actions) {
        totals.crossActionTries++;
        const answer = await ask(spot.index, { method: "POST", path: `${base}/${action}`, pin, ip: spot.ip, body });
        assert.equal(answer.status, 404, `${action}: ${answer.text}`);
      }
      // Another restaurant's dish isn't on this menu.
      const dish = await ask(spot.index, { method: "POST", path: `/api/r/${spot.slug}/parties/${spot.guests[0].id}/preorder`, ip: spot.ip, body: { items: [{ itemId: dishIds[other.index], qty: 1 }] } });
      assert.equal(dish.status, 400);
      const after = (await ask(other.index, { path: `/api/r/${other.slug}/parties/${victim.id}`, ip: other.ip })).text;
      assert.deepEqual(JSON.parse(after).party, JSON.parse(before).party, "the other restaurant's guest didn't change");
      const { tables } = ok(await ask(spot.index, { path: `/api/r/${spot.slug}/tables`, pin: spot.pins.staff, ip: spot.ip }));
      assert.ok(tables.every((t: { status: string; reservedFor: unknown; heldFor?: unknown }) => t.status === "available" && !t.reservedFor && !t.heldFor), "no table is held for a stranger");
    }),
  );

  // 7. Every host tells their first guest "Table 1" and seats their second at Table 2, all at once.
  await Promise.all(
    spots.map(async (spot) => {
      const [first, second] = spot.guests;
      const act = (guest: Guest, action: string, tableId: string) =>
        ask(spot.index, { method: "POST", path: `/api/r/${spot.slug}/parties/${guest.id}/${action}`, pin: spot.pins.host, ip: spot.ip, body: { tableId } });
      ok(await act(first, "notify", "T1"));
      ok(await act(second, "seat", "T2"));
      // The host's PIN: the staff screen isn't told who sits where.
      const { tables } = ok(await ask(spot.index, { path: `/api/r/${spot.slug}/tables`, pin: spot.pins.host, ip: spot.ip }));
      assert.equal(tables[0].reservedFor?.name, first.name);
      assert.equal(tables[1].partyId, second.id);
      assert.ok(tables.slice(2).every((t: { status: string }) => t.status === "available"));
    }),
  );
  return { spots, totals };
}
