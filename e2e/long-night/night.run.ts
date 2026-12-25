// A pretend 5-hour Friday night against the real built app on this computer, with the clock sped up.
// Three restaurants, walk-outs, no-shows, walk-ins, two hosts tapping at once on screens that are not equally
// fresh, an owner adding and removing a table, and the server killed mid-burst and started again.
//
// Pretend: the guests, how long they eat and how patient they are (my assumptions, below), and the database
// (test-support/redis-stand-in.ts, which outlives the server). Real: the app, its routes and its Redis client.

import { createHash } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { cpus, loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { quoteFor, type LineEntry, type WaitInfo } from "@/lib/wait";
import { activeInOrder } from "@/lib/line";
import type { Party } from "@/lib/party";
import { DEMO_SLUG, type Restaurant } from "@/lib/restaurants";
import { tableSuggestions, tableViews, type TableStates, type TableView } from "@/lib/tables";
import type { Role } from "@/lib/roles";
import { startStandIn } from "../../test-support/redis-stand-in";

const SEED = Number(process.env.NIGHT_SEED ?? 1);
// NIGHT_MODE=rough: 16 kills, each on a chosen save, so the server dies between two saves.
// NIGHT_MODE=control: the saved data is damaged on purpose, to show the checks below would notice.
const MODE = process.env.NIGHT_MODE ?? "normal";
// NIGHT_LABEL=release- keeps a rerun next to the older results instead of over them.
const LABEL = process.env.NIGHT_LABEL ?? "";
// NIGHT_UNTIL=50 stops after 50 pretend minutes, to repeat one moment many times.
const UNTIL = Number(process.env.NIGHT_UNTIL ?? 0);
// NIGHT_OLD_PHONE=1: guests don't send the retry id, like the app before Dec 24. Shows the count still notices.
const OLD_PHONE = process.env.NIGHT_OLD_PHONE === "1";
const PORT = Number(process.env.NIGHT_PORT ?? 3145);
const BASE = `http://127.0.0.1:${PORT}`;
const MIN = 60_000;
const STEP = 30_000;
const OPEN = Date.parse("2026-12-18T17:00:00-08:00");
const LAST_ARRIVAL = 285; // minutes after opening
const NIGHT = 300;
const DRAIN = 90; // after 10 PM nobody new comes; the line is played out so every wait gets an end

// ---- assumptions about guests ----
const SIZES: [number, number][] = [[1, 5], [2, 42], [3, 15], [4, 22], [5, 7], [6, 6], [8, 3]];
const MEAL_TIMES = Number(process.env.NIGHT_MEAL ?? 1); // 1.25 = everyone eats a quarter longer, to see if the results lean on my guess
const mealMinutes = (size: number) => MEAL_TIMES * (size <= 2 ? 48 : size <= 4 ? 58 : 72);
const NO_SHOW = 0.08;
const WALK_IN = 0.2;
const CHANGES_MIND = 0.05;
const PATIENCE_MEDIAN = 55;
const NO_SHOW_AFTER = 10; // minutes the host waits for a called party
// Parties arriving per hour as a share of what the tables can turn over in an hour.
const demand = (minute: number) => (minute < 120 ? 0.7 + (minute / 120) * 0.8 : Math.max(0.25, 1.5 - ((minute - 120) / 165) * 1.25));

function random(seed: number) {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = random(SEED);
const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

type Stage = "coming" | "line" | "called" | "seated" | "gone";
type Guest = {
  name: string; size: number; arriveAt: number; walkIn: boolean; noShow: boolean; patience: number; quitsAt: number | null;
  meal: number; returnDelay: number; stage: Stage; id: string | null; tries: number;
  quote: { low: number; high: number; mid: number; free: boolean } | null; quotedMid: number | null;
  joinedAt: number | null; calledAt: number | null; seatedAt: number | null; tableId: string | null;
  notifyOk: number; passedOver: number; end: string | null; restart: boolean; triedToGo: boolean;
  // For range.mjs: parties seated here before they joined, when they left without a table, and the range on the page
  // the first time a check found them still waiting past the top of the one they were told (5 minutes for "a table is free").
  seatedBefore: number; leftAt: number | null; overAt: { waited: number; low: number; high: number; free: boolean } | null;
};
type View = { parties: LineEntry[]; tables: TableView[] };
type Place = {
  key: string; slug: string; pins: Record<Role, string>; cookies: string[]; ip: string; guests: Guest[]; old: View | null;
  // Who is really sitting where, and when staff will tap.
  sitting: Map<string, Guest>; leaving: Map<string, number>; tableJobs: { at: number; tableId: string; action: "guests-left" | "clean" }[];
  changes: { at: number; seats: number; by: 1 | -1; done: boolean }[];
};

const clockFile = join(mkdtempSync(join(tmpdir(), "lineless-night-")), "clock");
let pretend = OPEN;
let setAt = Date.now();
function setClock(to: number) {
  pretend = to;
  setAt = Date.now();
  writeFileSync(clockFile, `${pretend} ${setAt}`, { flag: existsSync(clockFile) ? "r+" : "w" }); // same 27 bytes, over the old ones
}
const clock = () => pretend + (Date.now() - setAt);

const problems: string[] = [];
const interrupted: string[] = []; // rough nights: the save each kill landed on
const refused: Record<string, number> = {};
const seen = { restartDoubles: 0, savedAskingAgain: 0, savedButErrored: 0, kills: 0, requests: 0, statusPolls: 0, movedUpAfterRemoval: 0 };

let app: ChildProcess;
async function startApp(url: string) {
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    env: {
      ...process.env, NODE_ENV: "production", NODE_OPTIONS: `--require=${join(process.cwd(), "e2e/long-night/clock.cjs")}`, NIGHT_CLOCK: clockFile,
      KV_REST_API_URL: url, KV_REST_API_TOKEN: "local-stand-in", LINELESS_KEY_PREFIX: "tt-night", NEXT_TELEMETRY_DISABLED: "1",
      OWNER_PIN: "359148", HOST_PIN: "713206", STAFF_PIN: "482915",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(`${BASE}/api/r/demo/wait`)).ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("The local server didn't start.");
}
const stopApp = () =>
  new Promise<void>((resolve) => {
    app.once("exit", () => resolve());
    app.kill("SIGKILL"); // only ever the child this file started
  });

// ---- recording only (docs/WAIT-BASELINES.md): nothing below changes what any guest, host or request does ----
// What the app had saved about the room at the moment a new party is saved, before that save is carried out.
type Room = {
  place: number; ahead: number; tables: number;
  // Tables this party fits at: all, free and not held, and minutes since the guests at each taken one sat down.
  // The rest are being cleaned or held for a party that was called.
  fit: number; fitFree: number; fitTaken: number[];
  seatedAgo: number[]; // minutes since each of the last 5 parties sat down, newest first
  lastWaits: number[]; // how long the last 5 parties called (or sat straight down) had waited, newest first
};
const rooms = new Map<string, Room>();
type Db = Awaited<ReturnType<typeof startStandIn>>;
const tenth = (minutes: number) => Math.round(minutes * 10) / 10;
function readRoom(db: Db, party: Party): Room {
  const saved = <T>(key: string): T | null => JSON.parse(db.raw.values.get(`tt-night:${key}`)?.value ?? "null");
  const slug = party.restaurantSlug;
  const now = Date.parse(party.joinedAt);
  const ago = (iso: string) => (now - Date.parse(iso)) / MIN;
  const parties = [...(db.raw.sets.get(`tt-night:queue:${slug}`)?.keys() ?? [])].flatMap((id) => saved<Party>(`party:${id}`) ?? []);
  const { tables } = saved<Restaurant>(`restaurant:${slug}`)!;
  const fits = tableViews(tables, saved<TableStates>(`tables:${slug}`) ?? {}, parties, now).filter((t) => t.seats >= party.size);
  const ahead = activeInOrder(parties).length;
  const seated = parties.flatMap((p) => p.seatedAt ?? []).sort().reverse();
  const called = parties.flatMap((p) => { const at = p.notifiedAt ?? p.seatedAt; return at ? [{ at, waited: ago(p.joinedAt) - ago(at) }] : []; }).sort((a, b) => b.at.localeCompare(a.at));
  return {
    place: ahead + 1, ahead, tables: tables.length, fit: fits.length, fitFree: fits.filter((t) => t.status === "available" && !t.reservedFor).length,
    fitTaken: fits.filter((t) => t.status === "occupied").map((t) => tenth(ago(t.since))),
    seatedAgo: seated.slice(0, 5).map((at) => tenth(ago(at))), lastWaits: called.slice(0, 5).map((c) => tenth(c.waited)),
  };
}
const watch = (db: Db) => (commands: (string | number)[][]) => {
  for (const [name, key, value] of commands) {
    if (String(name).toUpperCase() !== "SET" || !String(key).startsWith("tt-night:party:") || db.raw.values.has(String(key))) continue;
    const party = JSON.parse(String(value)) as Party;
    if (party.restaurantSlug !== DEMO_SLUG) rooms.set(party.id, readRoom(db, party)); // the app fills its own sample line
  }
  return "ok" as const;
};
// Milliseconds from asking to the whole answer read, for every request that got one.
const requestMs: Record<string, number[]> = {};
const routeOf = (method: string, path: string) => `${method} ${path.replace(/^\/api\/r\/[^/]+/, "/api/r/[slug]").replace(/\/parties\/[^/]+/, "/parties/[id]").replace(/\/tables\/[^/]+/, "/tables/[id]")}`;

// status 0 = no answer (the server was down)
type Answer = { status: number; body: Record<string, unknown> & { error?: string } };
async function ask(place: Place | null, method: string, path: string, as: { pin?: string; cookie?: string } = {}, body?: unknown): Promise<Answer> {
  seen.requests++;
  const askedAt = performance.now();
  try {
    const response = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json", "x-forwarded-for": place?.ip ?? "10.0.0.1",
        ...(as.pin ? { "x-host-pin": as.pin } : {}), ...(as.cookie ? { cookie: as.cookie } : {}),
      },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    });
    const answer = { status: response.status, body: await response.json() };
    (requestMs[routeOf(method, path)] ??= []).push(tenth(performance.now() - askedAt));
    if (answer.status >= 400) {
      const key = `${answer.status} ${path.split("/").pop()!.replace(/^T\d+$/, "table")}: ${String(answer.body.error).replace(/Table \d+/g, "Table N").replace(/party of \d/, "party of N")}`;
      refused[key] = (refused[key] ?? 0) + 1;
    }
    return answer;
  } catch {
    return { status: 0, body: {} };
  }
}
const host = (place: Place, which: number) => ({ pin: place.pins.host, cookie: place.cookies[which] });
const look = async (place: Place, which: number): Promise<View | null> => {
  const answer = await ask(place, "GET", `/api/r/${place.slug}/queue`, host(place, which));
  return answer.status === 200 ? (answer.body as unknown as View) : null;
};

function makeGuests(key: string, tables: { seats: number; count: number }[]): Guest[] {
  const count = tables.reduce((n, t) => n + t.count, 0);
  const biggest = Math.max(...tables.map((t) => t.seats));
  const perHour = count * (60 / 62); // about an hour a table, cleaning included
  const guests: Guest[] = [];
  for (let minute = 0; ; ) {
    minute += -Math.log(1 - rnd()) * (60 / (perHour * demand(minute)));
    if (minute > LAST_ARRIVAL) return guests;
    let size = 0;
    do {
      let roll = rnd() * 100;
      size = SIZES.find(([, share]) => (roll -= share) < 0)?.[0] ?? 2;
    } while (size > biggest);
    const arriveAt = OPEN + minute * MIN;
    guests.push({
      name: `${key} ${guests.length + 1}`, size, arriveAt, walkIn: rnd() < WALK_IN, noShow: rnd() < NO_SHOW,
      patience: PATIENCE_MEDIAN * Math.exp(0.4 * normal()), quitsAt: rnd() < CHANGES_MIND ? arriveAt + (2 + rnd() * 25) * MIN : null,
      meal: Math.max(25, mealMinutes(size) + 12 * normal()), returnDelay: 0.5 + rnd() * 3.5,
      stage: "coming", id: null, tries: 0, quote: null, quotedMid: null, joinedAt: null, calledAt: null, seatedAt: null, tableId: null,
      notifyOk: 0, passedOver: 0, end: null, restart: false, triedToGo: false,
      seatedBefore: 0, leftAt: null, overAt: null,
    });
  }
}

async function openPlace(key: string, tables: { seats: number; count: number }[], index: number): Promise<Place> {
  const answer = await ask(null, "POST", "/api/restaurants", {}, {
    name: `Night ${key}`, avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables, menu: [{ name: "Lemonade", price: 4, group: "Drinks", description: "" }],
  });
  expect(answer.status).toBe(201);
  const { slug, pins } = answer.body as unknown as { slug: string; pins: Record<Role, string> };
  const place: Place = {
    key, slug, pins, cookies: [], ip: `10.1.0.${index + 1}`, guests: makeGuests(key, tables), old: null, sitting: new Map(), leaving: new Map(), tableJobs: [],
    changes: [{ at: OPEN + 90 * MIN, seats: 4, by: 1, done: false }, { at: OPEN + 210 * MIN, seats: 2, by: -1, done: false }],
  };
  for (let i = 0; i < 2; i++) {
    const signIn = await fetch(`${BASE}/api/r/${slug}/session`, { headers: { "x-host-pin": pins.host, "x-forwarded-for": place.ip } });
    place.cookies.push(signIn.headers.get("set-cookie")!.split(";")[0]);
  }
  return place;
}

const api = (place: Place, guest: Guest, action = "") => `/api/r/${place.slug}/parties/${guest.id}${action && `/${action}`}`;

function sitDown(place: Place, guest: Guest, tableId: string, at: number) {
  if (guest.stage === "seated") {
    if (guest.tableId !== tableId) problems.push(`${guest.name} seated at ${guest.tableId} and again at ${tableId}`);
    return;
  }
  if (guest.stage === "gone") problems.push(`${guest.name} seated after leaving (${guest.end})`);
  const already = place.sitting.get(tableId);
  if (already) problems.push(`${tableId} given to ${guest.name} while ${already.name} was still there`);
  Object.assign(guest, { stage: "seated", tableId, seatedAt: at, end: "seated" });
  place.sitting.set(tableId, guest);
  place.leaving.set(tableId, at + guest.meal * MIN);
}

async function arrive(place: Place, guest: Guest) {
  if (guest.tries === 0) {
    const wait = await ask(place, "GET", `/api/r/${place.slug}/wait`);
    if (wait.status !== 200) return; // no answer: they look again next step
    const { low, high, mid, tableFree } = quoteFor(wait.body as unknown as WaitInfo, guest.size)!; // makeGuests: every guest fits a table
    guest.quote = { low, high, mid, free: Boolean(tableFree) };
    if (low > guest.patience) return void Object.assign(guest, { stage: "gone", end: "didn't join, wait too long" });
  }
  guest.tries++;
  // Every try sends the same id, like the real join page and walk-in box.
  const tryId = createHash("sha256").update(`${SEED}:${place.slug}:${guest.name}`).digest("hex").slice(0, 32);
  const body = { name: guest.name, size: guest.size, ...(OLD_PHONE ? {} : { tryId }) };
  const answer = guest.walkIn
    ? await ask(place, "POST", `/api/r/${place.slug}/walk-ins`, host(place, 0), body)
    : await ask(place, "POST", `/api/r/${place.slug}/parties`, {}, body);
  if (answer.status !== 201) return; // they tap Join again next step
  const party = answer.body.party as LineEntry;
  guest.seatedBefore = place.guests.filter((g) => g.seatedAt !== null).length;
  Object.assign(guest, { stage: "line", id: party.id, quotedMid: party.quotedMinutes, joinedAt: Date.parse(party.joinedAt) });
}

async function giveUp(place: Place, guest: Guest) {
  guest.triedToGo = true;
  // A walk-in has no phone link: they tell the host, who taps Remove.
  const answer = guest.walkIn ? await ask(place, "POST", api(place, guest, "remove"), host(place, 0)) : await ask(place, "POST", api(place, guest, "leave"));
  if (answer.status !== 200) return;
  if (guest.stage === "seated") problems.push(`${guest.name} left and was seated`);
  Object.assign(guest, { stage: "gone", end: guest.walkIn ? "walk-in gave up" : "walked out", leftAt: clock() });
}

async function seat(place: Place, guest: Guest, tableId: string, which: number) {
  const answer = await ask(place, "POST", api(place, guest, "seat"), host(place, which), { tableId });
  if (answer.status === 200) sitDown(place, guest, tableId, Date.parse((answer.body.party as LineEntry).seatedAt!));
}

// One host working from the screen in front of them, using the app's own suggestions.
async function work(place: Place, view: View | null, which: number, now: number) {
  if (!view) return;
  const byId = new Map(place.guests.filter((g) => g.id).map((g) => [g.id!, g]));
  for (const party of view.parties.filter((p) => p.status === "notified")) {
    const guest = byId.get(party.id);
    if (!guest || !party.tableId) continue;
    const called = Date.parse(party.notifiedAt!);
    if (!guest.noShow && guest.stage === "called" && now >= called + guest.returnDelay * MIN) await seat(place, guest, party.tableId, which);
    else if (guest.noShow && now >= called + NO_SHOW_AFTER * MIN) {
      guest.triedToGo = true;
      const answer = await ask(place, "POST", api(place, guest, "no-show"), host(place, which));
      if (answer.status === 200) Object.assign(guest, { stage: "gone", end: guest.end ?? "no-show" });
    }
  }
  for (const { table, party } of tableSuggestions(view.tables, view.parties).filter((s) => s.party).slice(0, 3)) {
    const guest = party && byId.get(party.id);
    if (!guest) continue;
    // Half the walk-ins are standing right there and are sat down without being called.
    if (guest.walkIn && !guest.noShow && guest.stage === "line" && Number(guest.name.split(" ")[1]) % 2 === 0) {
      await seat(place, guest, table.id, which);
      continue;
    }
    const answer = await ask(place, "POST", api(place, guest, "notify"), host(place, which), { tableId: table.id });
    if (answer.status === 200) guest.notifyOk++;
  }
}

async function staff(place: Place, now: number) {
  for (const [tableId, at] of place.leaving) {
    if (now < at) continue;
    place.leaving.delete(tableId);
    place.sitting.delete(tableId);
    // Deterministic "how long until somebody taps": 1 to 3 minutes, then 2 to 5 to clean.
    const n = (Number(tableId.slice(1)) * 7 + Math.floor(at / MIN)) % 10;
    place.tableJobs.push({ at: at + (1 + n / 5) * MIN, tableId, action: "guests-left" });
    place.tableJobs.push({ at: at + (3 + n / 2) * MIN, tableId, action: "clean" });
  }
  for (const job of [...place.tableJobs].filter((j) => j.at <= now).sort((a, b) => a.at - b.at)) {
    const answer = await ask(place, "POST", `/api/r/${place.slug}/tables/${job.tableId}`, { pin: place.pins.staff }, { action: job.action });
    if (answer.status === 0) return; // tap again next step
    // 409 after a lost answer: the first tap did count. 404: the owner removed the table while it was being cleaned.
    if ([200, 404, 409].includes(answer.status)) place.tableJobs.splice(place.tableJobs.indexOf(job), 1);
  }
}

async function owner(place: Place, now: number) {
  for (const change of place.changes.filter((c) => !c.done && c.at <= now)) {
    const as = { pin: place.pins.owner };
    const settings = await ask(place, "GET", `/api/r/${place.slug}/settings`, as);
    if (settings.status !== 200) return;
    const tables = (settings.body.tables as { seats: number; count: number }[]).map((t) => (t.seats === change.seats ? { ...t, count: t.count + change.by } : t));
    change.done = (await ask(place, "POST", `/api/r/${place.slug}/settings`, as, { ...settings.body, tables })).status === 200;
  }
}

const askingAgain = new Set<Guest>();
// With nothing in flight, compare the app with who is really in the room.
async function check(place: Place, when: string, afterRestart: boolean) {
  const view = await look(place, 0);
  if (!view) return void problems.push(`${when} ${place.key}: the host's screen didn't load`);
  const known = new Map(place.guests.filter((g) => g.id).map((g) => [g.id!, g]));
  const inLine = new Map<string, LineEntry>();
  const unheard = new Set<Guest>();
  let removed = 0;
  for (const party of view.parties) {
    if (inLine.has(party.id)) problems.push(`${when} ${party.name} is in line twice under one id`);
    inLine.set(party.id, party);
    if (known.has(party.id)) continue;
    // Saved, but the guest never got the answer (server killed). They tap Join again next step.
    const guest = place.guests.find((g) => g.name === party.name)!;
    if (!guest.restart) problems.push(`${when} ${party.name} is in line without having been told`);
    if (!guest.id && !unheard.has(guest)) {
      unheard.add(guest);
      if (!askingAgain.has(guest)) seen.savedAskingAgain++; // each guest once, not once per look
      askingAgain.add(guest);
      continue;
    }
    // They already have a place, so this one is an extra spot. The host removes it.
    seen.restartDoubles++;
    await ask(place, "POST", `/api/r/${place.slug}/parties/${party.id}/remove`, host(place, 0));
    removed++;
  }
  const spots = new Map<string, string[]>();
  for (const table of view.tables) if (table.partyId) spots.set(table.partyId, [...(spots.get(table.partyId) ?? []), table.id]);
  for (const [id, ids] of spots) if (ids.length > 1) problems.push(`${when} ${known.get(id)?.name} is on the map at ${ids.join(" and ")}`);

  for (const guest of place.guests) {
    if (!guest.id) continue;
    const party = inLine.get(guest.id);
    if (guest.stage === "line" || guest.stage === "called") {
      if (!party) {
        const table = spots.get(guest.id)?.[0];
        if (table && afterRestart) {
          seen.savedButErrored++;
          sitDown(place, guest, table, clock());
        } else if (guest.triedToGo && afterRestart) {
          seen.savedButErrored++;
          Object.assign(guest, { stage: "gone", end: guest.calledAt ? "no-show" : guest.walkIn ? "walk-in gave up" : "walked out" });
        } else problems.push(`${when} LOST: ${guest.name} (${guest.stage}) is not in line and not at a table`);
        continue;
      }
      const waited = (clock() - guest.joinedAt!) / MIN;
      if (party.status === "waiting" && !guest.overAt && waited > (guest.quote!.free ? 5 : guest.quote!.high)) {
        guest.overAt = { waited, low: party.estimate!.low, high: party.estimate!.high, free: Boolean(party.estimate!.tableFree) };
      }
      if (party.status === "notified") {
        const at = Date.parse(party.notifiedAt!);
        if (guest.calledAt !== null && guest.calledAt !== at) problems.push(`${when} ${guest.name} was called again`);
        if (guest.calledAt === null) {
          Object.assign(guest, { stage: "called", calledAt: at, tableId: party.tableId });
          for (const other of place.guests) if (other.stage === "line" && other.joinedAt! < guest.joinedAt!) other.passedOver++;
        }
      }
    } else if (party && !guest.end?.match(/walked out|gave up/)) problems.push(`${when} ${guest.name} is ${guest.stage} but still in line`);
    if (guest.stage === "seated" && guest.seatedAt !== null && place.sitting.get(guest.tableId!) === guest && spots.get(guest.id)?.[0] !== guest.tableId) {
      problems.push(`${when} ${guest.name} sits at ${guest.tableId} but the map says ${spots.get(guest.id) ?? "nowhere"}`);
    }
    if (guest.notifyOk > 1) problems.push(`${when} ${guest.name}: Notify said yes ${guest.notifyOk} times`);
  }

  // A few guests look at their own phone: same place in line as the host sees? If this check just removed an
  // extra spot, everyone behind it has moved up, so the host's screen has to be read again first.
  const newest = removed ? await look(place, 0) : view;
  if (!newest) return void problems.push(`${when} ${place.key}: the host's screen didn't load again`);
  const onScreen = new Map(newest.parties.map((p) => [p.id, p]));
  const phones = place.guests.filter((g) => !g.walkIn && (g.stage === "line" || g.stage === "called")).slice(0, 2);
  for (const guest of phones) {
    seen.statusPolls++;
    const answer = await ask(place, "GET", api(place, guest));
    const mine = answer.body as { position?: number; party?: LineEntry };
    const hosts = onScreen.get(guest.id!);
    if (removed && mine.position !== inLine.get(guest.id!)?.position) seen.movedUpAfterRemoval++;
    if (mine.position !== hosts?.position || mine.party?.status !== hosts?.status) {
      problems.push(`${when} ${guest.name}'s phone says ${mine.party?.status} ${mine.position}, the host's screen says ${hosts?.status} ${hosts?.position}`);
    }
  }
  place.old = view;
}

// Control only: take one waiting guest out of the line, call one again, and seat one at a second table.
const damaged = new Set<string>();
function damage(db: Awaited<ReturnType<typeof startStandIn>>, place: Place) {
  const once = (kind: string, guest: Guest | undefined, change: (guest: Guest) => void) => {
    if (!guest || damaged.has(kind)) return;
    damaged.add(kind);
    change(guest);
  };
  const edit = (key: string, change: (value: Record<string, never>) => void) => {
    const entry = db.raw.values.get(key)!;
    const value = JSON.parse(entry.value);
    change(value);
    entry.value = JSON.stringify(value);
  };
  once("LOST", place.guests.find((g) => g.stage === "line"), (g) => db.raw.sets.get(`tt-night:queue:${place.slug}`)!.delete(g.id!));
  once("called again", place.guests.filter((g) => g.stage === "called").sort((a, b) => b.calledAt! - a.calledAt!)[0], (g) => edit(`tt-night:party:${g.id}`, (p) => Object.assign(p, { notifiedAt: new Date(clock()).toISOString() })));
  once("on the map at", place.guests.find((g) => g.stage === "seated" && place.sitting.get(g.tableId!) === g), (g) =>
    edit(`tt-night:tables:${place.slug}`, (t) => Object.assign(t[Object.keys(t).find((id) => id !== g.tableId)!], { status: "occupied", partyId: g.id })),
  );
}

const label = (now: number) => new Date(now).toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });

it(`a pretend Friday night, seed ${SEED}`, async () => {
  const started = Date.now();
  setClock(OPEN);
  const db = await startStandIn(clock);
  db.onRequest = watch(db);
  const loadAtStart = loadavg()[0];
  const perLook: { commands: number; bytes: number }[] = [];
  try {
    await startApp(db.url);
    const page = await fetch(`${BASE}/`);
    const headers = Object.fromEntries(["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "x-powered-by"].map((h) => [h, page.headers.get(h)]));
    const places = await Promise.all([
      openPlace("Small", [{ seats: 2, count: 3 }, { seats: 4, count: 4 }, { seats: 6, count: 1 }], 0),
      openPlace("Medium", [{ seats: 2, count: 5 }, { seats: 4, count: 7 }, { seats: 6, count: 2 }, { seats: 8, count: 1 }], 1),
      openPlace("Large", [{ seats: 2, count: 8 }, { seats: 4, count: 12 }, { seats: 6, count: 3 }, { seats: 8, count: 2 }], 2),
    ]);
    const killAt = OPEN + (135 + Math.floor(rnd() * 30)) * MIN;
    const killDelay = 5 + Math.floor(rnd() * 40); // real ms into the burst
    let restartNote = "";
    const kills = MODE === "rough" ? new Set(Array.from({ length: 16 }, (_, i) => OPEN + (30 + i * 15) * MIN)) : new Set(MODE === "normal" ? [killAt] : []);
    const end = OPEN + (UNTIL || (MODE === "control" ? 110 : NIGHT + DRAIN)) * MIN;
    let lastKill = 0;

    for (let now = OPEN; now <= end; now += STEP) {
      if (now > OPEN + NIGHT * MIN && places.every((p) => p.guests.every((g) => g.end))) break;
      setClock(now);
      const killing = kills.has(now);
      const fresh = await Promise.all(places.map((place) => look(place, 0)));
      let dead: Promise<void> | null = null;
      if (killing && MODE === "rough") {
        let left = 1 + Math.floor(rnd() * 8);
        db.onRequest = (commands) => {
          watch(db)(commands);
          const save = commands.map((c) => c.join(" ")).find((c) => /^(EVAL|SET|ZADD) /i.test(c) && /tt-night:(party|queue|tables):/.test(c));
          if (save && --left === 0) {
            dead = stopApp(); // this save is still carried out, but nobody hears the answer
            const kind = /tt-night:(party|queue|tables):/.exec(save)![1];
            const status = kind === "party" ? /.*"status":"(\w+)"/.exec(save)?.[1] : "";
            interrupted.push(`${label(now)} ${kind} ${status}`.trim());
          }
          return "ok";
        };
      }
      const jobs = places.flatMap((place, i) => {
        const due = (g: Guest) => g.arriveAt <= now || (killing && g.arriveAt <= now + 10 * MIN); // a burst at the door
        const coming = place.guests.filter((g) => g.stage === "coming" && due(g));
        if (killing) coming.forEach((g) => (g.restart = true));
        const quitting = place.guests.filter(
          (g) => g.stage === "line" && (now > g.joinedAt! + g.patience * MIN || (g.quitsAt !== null && now > g.quitsAt)),
        );
        const guests = () => [...coming.map((g) => arrive(place, g)), ...quitting.map((g) => giveUp(place, g))];
        const hosts = () => [work(place, fresh[i], 0, now), work(place, place.old, 1, now)]; // host 2's screen is one step behind
        // Rough nights: hosts tap first, so some kills land on a Notify or a Seat and not only on joins.
        return [...(MODE === "rough" ? [...hosts(), ...guests()] : [...guests(), ...hosts()]), staff(place, now), owner(place, now)];
      });
      if (killing) {
        if (MODE === "rough") await Promise.all(jobs);
        else await new Promise((resolve) => setTimeout(resolve, killDelay));
        db.onRequest = watch(db);
        await (dead ?? stopApp());
        await Promise.all(jobs);
        lastKill = now;
        seen.kills++;
        restartNote = MODE === "rough" ? "every 15 minutes, on a chosen save" : `killed at ${label(now)}, ${killDelay} ms into the burst`;
        await startApp(db.url);
      } else await Promise.all(jobs);

      const before = { ...db.stats };
      await look(places[1], 0);
      perLook.push({ commands: db.stats.commands - before.commands, bytes: db.stats.bytesOut - before.bytesOut });
      await Promise.all(places.map((place) => check(place, label(now), lastKill > 0 && now <= lastKill + 5 * MIN)));
      if (MODE === "control" && now >= OPEN + 100 * MIN) damage(db, places[2]);
    }

    const all = places.flatMap((p) => p.guests.map((g) => ({ ...g, place: p.key })));
    const insights = [];
    for (const place of places) {
      const answer = await ask(place, "GET", `/api/r/${place.slug}/queue`, host(place, 0));
      const stats = answer.body.stats as { walkaways: number; avgWaitMinutes: number };
      const count = (end: string) => place.guests.filter((g) => g.end === end).length;
      const report = (await ask(place, "GET", `/api/r/${place.slug}/insights`, { pin: place.pins.owner })).body;
      insights.push({ appAccuracy: JSON.stringify(report).match(/"estimateAccuracy":([^,}]+)/)?.[1], place: place.key, appWalkaways: stats.walkaways, realWalkaways: count("walked out") + count("no-show"), realSeated: count("seated"), appAvgWait: stats.avgWaitMinutes });
    }
    const looks = (key: "commands" | "bytes") => perLook.slice(0, (NIGHT * MIN) / STEP).reduce((n, p) => n + p[key], 0) / ((NIGHT * MIN) / STEP);
    const ends: Record<string, number> = {};
    for (const g of all) ends[g.end ?? `still ${g.stage}`] = (ends[g.end ?? `still ${g.stage}`] ?? 0) + 1;
    const result = {
      seed: SEED, realSeconds: Math.round((Date.now() - started) / 1000), restart: restartNote, parties: all.length, ends, ...seen, interrupted, problems,
      calledWithoutAnAnswer: all.filter((g) => g.calledAt !== null && g.notifyOk === 0).length, refused, insights, headers,
      mediumHostLook: { commands: looks("commands"), kilobytes: looks("bytes") / 1024 },
      tableChanges: places.map((p) => p.changes.filter((c) => c.done).length),
      machine: { chip: cpus()[0].model, cores: cpus().length, loadAtStart, loadAtEnd: loadavg()[0] }, requestMs,
      guests: all.map((g) => ({
        place: g.place, size: g.size, walkIn: g.walkIn, end: g.end, joined: g.joinedAt && Math.round((g.joinedAt - OPEN) / 6000) / 10, quote: g.quote, quotedMid: g.quotedMid,
        called: g.calledAt && g.joinedAt && (g.calledAt - g.joinedAt) / MIN, seated: g.seatedAt && g.joinedAt && (g.seatedAt - g.joinedAt) / MIN, passedOver: g.passedOver, notifyOk: g.notifyOk,
        seatedBefore: g.seatedBefore, left: g.leftAt && g.joinedAt && (g.leftAt - g.joinedAt) / MIN, overAt: g.overAt,
        room: rooms.get(g.id ?? "") ?? null,
      })),
    };
    writeFileSync(`e2e/long-night/results/${LABEL}${MODE === "normal" ? "" : `${MODE}-`}seed-${SEED}${MEAL_TIMES === 1 ? "" : `-meals-${MEAL_TIMES}`}.json`, `${JSON.stringify(result)}\n`);
    const { guests: _guests, requestMs: _requestMs, ...summary } = result;
    void [_guests, _requestMs];
    console.info(`NIGHT ${JSON.stringify({ ...summary, problems: problems.slice(0, 15), problemCount: problems.length }, null, 1)}`);
    if (MODE === "control") {
      expect([...damaged].sort()).toEqual(["LOST", "called again", "on the map at"]);
      for (const kind of damaged) expect(problems.some((p) => p.includes(kind)), kind).toBe(true);
    } else expect(problems).toEqual([]);
  } finally {
    if (app && app.exitCode === null && app.signalCode === null) await stopApp();
    await db.close();
  }
});
