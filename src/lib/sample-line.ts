// SERVER ONLY: the home page's one-tap sample line. A visitor joins the demo restaurant's line under
// a made-up name, with a few made-up parties ahead if nobody is waiting. Demo restaurant only.

import { clientIp } from "./access";
import { fireOrder } from "./food";
import { activeInOrder } from "./line";
import { isActive, type Party } from "./party";
import { validatePreorder } from "./preorder";
import { DEMO_SLUG, type Restaurant } from "./restaurants";
import { withoutCommand } from "./safe-error";
import { SAMPLE_GUESTS, type SampleGuest } from "./sample-guests";
import {
  createParty,
  deleteParties,
  getParty,
  getTableStates,
  increment,
  listParties,
  readJson,
  replaceJson,
  resetTables,
  setPreorder,
  storeKey,
  updatePartyStatus,
  updateTable,
  type UpdateResult,
} from "./store";
import { notifiedFor, tableViews, waitingIds } from "./tables";
import { quoteFor, waitInfo } from "./wait";

export const MAX_SAMPLE_JOINS = 30;
const JOIN_WINDOW_SECONDS = 60 * 60;
// Nobody at the host stand seats these, so they go away by themselves. The longest any one-tap visitor stays.
export const SAMPLE_MAX_AGE_MS = 60 * 60_000;
const SEED_LOCK_SECONDS = 10;

const MINUTE = 60_000;
// A made-up guest gets a table after this long, so the line moves and nobody looks forgotten.
const MADE_UP_WAIT_MS = 25 * MINUTE;
// Too late to seat them believably (nobody had the demo open): they just go.
const MADE_UP_TOO_LATE_MS = 35 * MINUTE;
// Someone who typed their own name on the demo's join page, and is long gone.
export const DEMO_GUEST_MAX_AGE_MS = 90 * MINUTE;
// An empty line fills up again once nobody has touched the demo for this long.
const IDLE_MS = 5 * MINUTE;
// After "Reset demo" no made-up guests come in for this long, so a presenter starts from nothing.
const QUIET_MS = 30 * MINUTE;
// Made-up guests who are done are deleted after this long, so the demo doesn't pile up records.
const FORGET_MS = 2 * 60 * MINUTE;
const JUST_SEATED = { name: "Skipper", size: 2, waited: 14 };
// Who comes in when the last made-up guest gets a table while someone is watching.
const NEXT_IN: SampleGuest[] = [
  { name: "Clem", size: 2, minutesAgo: 9 },
  { name: "Oona", size: 4, minutesAgo: 5 },
  { name: "Ray", size: 2, minutesAgo: 1 },
];
const MADE_UP_NAMES = new Set([...SAMPLE_GUESTS, ...NEXT_IN, JUST_SEATED].map((g) => g.name));
// Guests no person added. Someone may type one of those names, so the mark counts; the name is only for
// one-tap records saved before the mark existed.
const addedByApp = (p: Party) => p.madeUp === true || (p.sample === true && MADE_UP_NAMES.has(p.name));
const VISITOR_SIZE = 2;
const VISITOR_NAMES = ["Pearl", "Reef", "Kelp", "Wade", "Brooke", "Shelly", "Gill", "Cliff", "Sailor", "Misty", "Drift", "Tide"];

// The sample floor starts with this many tables being cleaned. Visitors who seat themselves use them up.
const SPARE_TABLES = 2;
const MAX_SPARE_TABLES = 5;
// A visitor who called themselves and wandered off keeps their table this long, then it can be given away.
const HOLD_MS = 10 * 60_000;
// When every table is promised, whoever has looked at "Your table is ready!" this long gives theirs up.
const SEEN_MS = 60_000;
// Past this many visitors in line, the ones who tried it a while ago make room, so a new one isn't #18.
const CROWD = 6;
const TRIED_MS = 10 * MINUTE;

export type SampleJoin = { ok: true; party: Party; created: boolean } | { ok: false; reason: "too_many" };

// Adds made-up waiting parties, oldest first, each quoted like a real join.
export async function addSampleGuests(restaurant: Restaurant, guests: SampleGuest[], sample = false): Promise<number> {
  const now = Date.now();
  for (const guest of guests) {
    const parties = await listParties(restaurant.slug);
    const states = await getTableStates(restaurant);
    const quote = quoteFor(waitInfo(parties, restaurant.tables, states, now), guest.size);
    const joinedAt = now - guest.minutesAgo * 60_000;
    const party = await createParty(restaurant.slug, guest.name, guest.size, quote.mid, joinedAt, false, sample, true);
    if (guest.preorder) {
      // Same checks as a guest's own order, so sample data can never hold an invalid order.
      const check = validatePreorder(guest.preorder, restaurant.menu);
      if (check.ok) await setPreorder(restaurant.slug, party.id, check.items);
    }
  }
  return guests.length;
}

// Keeps a table within reach for everyone trying the sample restaurant: nobody works there to clear one,
// so the guests who have been sitting longest leave. A visitor's own table goes only when no other is left.
// Tables still have to be cleaned. If that isn't enough, visitors who were called and never sat down give theirs up.
export async function keepSampleTables(restaurant: Restaurant): Promise<void> {
  const parties = await listParties(restaurant.slug);
  const visitors = parties.filter((p) => p.status === "waiting" && !addedByApp(p)).length;
  const states = await getTableStates(restaurant);
  const views = tableViews(restaurant.tables, states, parties, Date.now());
  const spare = views.filter((t) => t.status === "cleaning" || (t.status === "available" && !t.reservedFor)).length;
  const missing = Math.min(MAX_SPARE_TABLES, Math.max(SPARE_TABLES, visitors)) - spare;
  if (missing <= 0) return;
  const seated = new Set(parties.filter((p) => !addedByApp(p)).map((p) => p.id));
  const isVisitors = (id: string) => Number(seated.has(states[id].partyId ?? ""));
  const longest = views
    .filter((t) => t.status === "occupied")
    .sort((a, b) => isVisitors(a.id) - isVisitors(b.id) || a.since.localeCompare(b.since));
  for (const table of longest.slice(0, missing)) await updateTable(restaurant, table.id, { kind: "guests-left" });

  const held = new Set(views.flatMap((t) => (t.reservedFor ? [t.reservedFor.partyId] : [])));
  const gone = parties
    .filter((p) => p.sample && held.has(p.id) && p.notifiedAt && Date.now() - new Date(p.notifiedAt).getTime() > HOLD_MS)
    .sort((a, b) => a.notifiedAt!.localeCompare(b.notifiedAt!));
  for (const p of gone.slice(0, Math.max(0, missing - longest.length))) {
    await updatePartyStatus(restaurant.slug, p.id, { status: "left", leftReason: "removed" }, "notified");
  }
}

const at = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

// Visitors who called themselves and have had time to see it, longest ago first.
const seenIt = (parties: Party[]) =>
  parties
    .filter((p) => p.sample && !addedByApp(p) && p.status === "notified" && Date.now() - at(p.notifiedAt) > SEEN_MS)
    .sort((a, b) => at(a.notifiedAt) - at(b.notifiedAt));

// Their visit ends the way it would have: seated. Their table goes to the next visitor.
async function finishVisit(restaurant: Restaurant, visitor: Party): Promise<void> {
  const tableId = visitor.tableId ?? undefined;
  const done = await updatePartyStatus(restaurant.slug, visitor.id, { status: "seated", tableId }, "notified");
  if (done.ok && tableId) await updateTable(restaurant, tableId, { kind: "release", partyId: visitor.id });
}

async function thinCrowd(restaurant: Restaurant): Promise<void> {
  const parties = await listParties(restaurant.slug);
  const visitors = activeInOrder(parties).filter((p) => p.sample && !addedByApp(p));
  const extra = visitors.length - CROWD;
  if (extra <= 0) return;
  const seen = seenIt(visitors).slice(0, extra);
  for (const p of seen) await finishVisit(restaurant, p);
  const tried = visitors.filter((p) => p.status === "waiting" && Date.now() - at(p.joinedAt) > TRIED_MS);
  for (const p of tried.slice(0, extra - seen.length)) {
    await updatePartyStatus(restaurant.slug, p.id, { status: "left", leftReason: "removed" }, "waiting");
  }
}
const isMadeUp = (p: Party) => p.sample === true && addedByApp(p);

// In the demo's line for longer than anyone would believe.
function isStale(p: Party, now: number): boolean {
  if (!isActive(p)) return false;
  // Called a moment ago: someone is trying it right now.
  if (p.notifiedAt && now - at(p.notifiedAt) <= HOLD_MS) return false;
  const waited = now - at(p.joinedAt);
  if (isMadeUp(p)) return waited >= MADE_UP_WAIT_MS;
  // A one-tap visitor stays past the wait they were quoted.
  if (p.sample) return waited > Math.min(SAMPLE_MAX_AGE_MS, Math.max(30, (p.quotedMinutes ?? 0) + 10) * MINUTE);
  // "Add sample guests" on the host stand.
  if (addedByApp(p)) return waited > SAMPLE_MAX_AGE_MS;
  return waited > DEMO_GUEST_MAX_AGE_MS;
}

// The table a made-up guest gets: the smallest that fits, then whichever has been taken longest.
// Never one where a visitor sits, or that someone at the host stand filled a moment ago.
async function tableToTurnOver(restaurant: Restaurant, size: number): Promise<string | undefined> {
  const [states, parties] = await Promise.all([getTableStates(restaurant), listParties(restaurant.slug)]);
  const visitors = new Set(parties.filter((p) => !isMadeUp(p)).map((p) => p.id));
  return restaurant.tables
    .filter((t) => t.seats >= size && states[t.id]?.status === "occupied")
    .filter((t) => !visitors.has(states[t.id].partyId ?? "") && Date.now() - at(states[t.id].since) > IDLE_MS)
    .sort((a, b) => a.seats - b.seats || states[a.id].since.localeCompare(states[b.id].since))[0]?.id;
}

async function seatMadeUp(restaurant: Restaurant, party: Party): Promise<boolean> {
  const tableId = await tableToTurnOver(restaurant, party.size);
  if (!tableId) return false;
  for (const kind of ["guests-left", "clean"] as const) {
    if (!(await updateTable(restaurant, tableId, { kind })).ok) return false;
  }
  // A visitor may have been called to this table the moment it was clean: then it's theirs.
  const now = await listParties(restaurant.slug);
  const seat = { kind: "seat", partyId: party.id, notifiedHere: notifiedFor(tableId, now), waiting: waitingIds(now) } as const;
  if (!(await updateTable(restaurant, tableId, seat)).ok) return false;
  if ((await updatePartyStatus(restaurant.slug, party.id, { status: "seated", tableId }, "waiting")).ok) return true;
  // The host called or seated them a moment ago: don't leave a ghost at this table.
  await updateTable(restaurant, tableId, { kind: "guests-left" });
  return false;
}

// Moves everyone stale out of the line: a made-up guest who is due gets a table, the rest go.
// "removed" is the restaurant tidying up: it never counts as a walkaway.
async function clearStale(restaurant: Restaurant, parties: Party[], now: number): Promise<void> {
  for (const p of parties.filter((p) => isStale(p, now))) {
    const due = isMadeUp(p) && p.status === "waiting" && now - at(p.joinedAt) < MADE_UP_TOO_LATE_MS;
    if (due && (await seatMadeUp(restaurant, p))) continue;
    // Only from the state just read: the host may have called them a moment ago.
    await updatePartyStatus(restaurant.slug, p.id, { status: "left", leftReason: "removed" }, p.status === "notified" ? "notified" : "waiting");
  }
}

const seedLock = async (slug: string) => (await increment(storeKey("sampleseed", slug), SEED_LOCK_SECONDS)) === 1;
const quietKey = (slug: string) => storeKey("samplequiet", slug);

// "Reset demo" was pressed: add no made-up guests for a while, counted from the latest press.
export async function keepLineEmpty(slug: string): Promise<void> {
  const saved = await readJson<number>(quietKey(slug));
  await replaceJson(quietKey(slug), saved, Date.now() + QUIET_MS);
}

const isQuiet = async (slug: string, now: number) => now < ((await readJson<number>(quietKey(slug))) ?? 0);

type Jobs = { anyStale: boolean; fill: boolean; nobodySeated: boolean };

// What the demo's line needs right now. Asks the store for more only when the line is empty.
async function jobsFor(restaurant: Restaurant, parties: Party[], now: number): Promise<Jobs> {
  const left = parties.filter((p) => isActive(p) && !isStale(p, now));
  const idle = (times: number[]) => now - Math.max(0, ...times) > IDLE_MS;
  const fill =
    left.length === 0 &&
    idle(parties.flatMap((p) => [at(p.joinedAt), at(p.notifiedAt), at(p.seatedAt), at(p.leftAt)])) &&
    !(await isQuiet(restaurant.slug, now)) &&
    // Someone may still be clearing or cleaning tables.
    idle(Object.values(await getTableStates(restaurant)).map((t) => at(t.since)));
  return {
    anyStale: parties.some((p) => isStale(p, now)),
    fill,
    // The one-tap line opened, but nobody has been seated lately, so there would be no average wait.
    nobodySeated: left.some(isMadeUp) && !parties.some((p) => now - at(p.seatedAt) < FORGET_MS),
  };
}
const needed = (jobs: Jobs) => jobs.anyStale || jobs.fill || jobs.nobodySeated;

// Keeps the demo's line believable for whoever looks at it, with nobody working there. The screens
// that show the line call this with the parties they just read; true = something changed, read again.
// Does nothing for any other restaurant. A failure here never breaks the screen that asked.
export async function refreshSampleLine(restaurant: Restaurant, parties: Party[]): Promise<boolean> {
  if (restaurant.slug !== DEMO_SLUG) return false;
  try {
    if (!needed(await jobsFor(restaurant, parties, Date.now()))) return false;
    if (!(await seedLock(restaurant.slug))) return false;
    // Someone may have joined, or pressed Reset demo, just before the lock.
    await runJobs(restaurant, await listParties(restaurant.slug));
    return true;
  } catch (error) {
    console.error("[LineLess] The sample line could not be refreshed.", withoutCommand(error));
    return false;
  }
}

async function runJobs(restaurant: Restaurant, parties: Party[]): Promise<void> {
  const { slug } = restaurant;
  const now = Date.now();
  const jobs = await jobsFor(restaurant, parties, now);
  if (!needed(jobs)) return;

  await clearStale(restaurant, parties, now);
  const done = parties.filter((p) => isMadeUp(p) && !isActive(p) && now - (at(p.seatedAt) || at(p.leftAt)) > FORGET_MS);
  await deleteParties(slug, done.map((p) => p.id));
  if (jobs.fill) {
    // Nobody is in line, so the floor starts over too: no table that stood free while guests waited.
    // Someone the host seated a while ago may still be looking at their table, so they keep it.
    const sitting = (p: Party) => !addedByApp(p) && p.status === "seated" && now - at(p.seatedAt) < DEMO_GUEST_MAX_AGE_MS;
    await resetTables(restaurant, parties.filter(sitting));
    await addSampleGuests(restaurant, SAMPLE_GUESTS.slice(0, 3), true);
  } else if (jobs.anyStale && !(await listParties(slug)).some(isActive) && !(await isQuiet(slug, now))) {
    // The last one just got a table: the next guests come in. Not the names already sitting down.
    const seated = (guest: SampleGuest) => Math.max(0, ...parties.filter((p) => p.name === guest.name).map((p) => at(p.joinedAt)));
    const first = SAMPLE_GUESTS.slice(0, 3);
    await addSampleGuests(restaurant, seated(first[0]) > seated(NEXT_IN[0]) ? NEXT_IN : first, true);
  }
  const { name, size, waited } = JUST_SEATED;
  if ((jobs.fill || jobs.nobodySeated) && (await tableToTurnOver(restaurant, size))) {
    const guest = await createParty(slug, name, size, waited, now - waited * MINUTE, false, true, true);
    if (!(await seatMadeUp(restaurant, guest))) await deleteParties(slug, [guest.id]);
  }
  await keepSampleTables(restaurant);
}

function freeName(inLine: Party[]): string {
  const taken = new Set(inLine.map((p) => p.name));
  const free = VISITOR_NAMES.filter((name) => !taken.has(name));
  if (free.length > 0) return free[Math.floor(Math.random() * free.length)];
  let n = 2;
  while (taken.has(`${VISITOR_NAMES[0]} ${n}`)) n++;
  return `${VISITOR_NAMES[0]} ${n}`;
}

// `savedPartyId`: the spot this phone already has. If it's still in line, they get it back.
export async function joinSampleLine(request: Request, restaurant: Restaurant, savedPartyId: string | null): Promise<SampleJoin> {
  const { slug } = restaurant;
  const saved = savedPartyId ? await getParty(slug, savedPartyId) : null;
  if (saved && isActive(saved)) {
    await keepSampleTables(restaurant);
    return { ok: true, party: saved, created: false };
  }

  if ((await increment(storeKey("samplejoin", clientIp(request)), JOIN_WINDOW_SECONDS)) > MAX_SAMPLE_JOINS) {
    return { ok: false, reason: "too_many" };
  }

  // The lock stops two visitors (or a host stand refreshing the line) from doing this twice.
  if (await seedLock(slug)) {
    await clearStale(restaurant, await listParties(slug), Date.now());
    await thinCrowd(restaurant);
    // Someone to wait behind.
    if (!(await listParties(slug)).some((p) => p.status === "waiting")) {
      await addSampleGuests(restaurant, SAMPLE_GUESTS.slice(0, 3), true);
    }
  }

  const parties = await listParties(slug);
  const inLine = activeInOrder(parties);
  const states = await getTableStates(restaurant);
  const quote = quoteFor(waitInfo(parties, restaurant.tables, states, Date.now()), VISITOR_SIZE);
  const party = await createParty(slug, freeName(inLine), VISITOR_SIZE, quote.mid, Date.now(), false, true);
  await keepSampleTables(restaurant);
  return { ok: true, party, created: true };
}

export const SAMPLE_VISITORS_ONLY = "Only the host can call this party.";
export const NO_SAMPLE_TABLE = "Every table is taken right now. Please try again in a minute.";

type NotUpdated = Extract<UpdateResult, { ok: false }>["reason"];
export type SampleCall = { ok: true; party: Party } | { ok: false; reason: NotUpdated | "not_a_visitor" | "no_table" };

// Tables nobody sits at or was promised, clean ones first, then the smallest.
async function tablesToHold(restaurant: Restaurant, parties: Party[], size: number) {
  const isDirty = (status: string) => Number(status === "cleaning");
  return tableViews(restaurant.tables, await getTableStates(restaurant), parties, Date.now())
    .filter((t) => t.status !== "occupied" && !t.reservedFor && t.seats >= size)
    .sort((a, b) => isDirty(a.status) - isDirty(b.status) || a.seats - b.seats || a.number - b.number);
}

// The host's Notify, done by a one-tap visitor for themselves: hold a table that fits, then call them
// to it. Goes around whoever is ahead of them. Same holds as the host stand, so a table is never promised twice.
export async function callSampleVisitor(restaurant: Restaurant, partyId: string): Promise<SampleCall> {
  const { slug } = restaurant;
  const visitor = await getParty(slug, partyId);
  if (!visitor) return { ok: false, reason: "not_found" };
  if (!visitor.sample || addedByApp(visitor)) return { ok: false, reason: "not_a_visitor" };
  // A second tap, or the host stand got there first.
  if (visitor.status === "notified") return { ok: true, party: visitor };
  if (visitor.status !== "waiting") return { ok: false, reason: "not_in_line" };

  await keepSampleTables(restaurant);
  let parties = await listParties(slug);
  let options = await tablesToHold(restaurant, parties, visitor.size);
  const [longest] = seenIt(parties);
  if (options.length === 0 && longest) {
    await finishVisit(restaurant, longest);
    parties = await listParties(slug);
    options = await tablesToHold(restaurant, parties, visitor.size);
  }

  for (const table of options) {
    if (table.status === "cleaning") await updateTable(restaurant, table.id, { kind: "clean" });
    const hold = await updateTable(restaurant, table.id, {
      kind: "hold",
      partyId,
      notifiedHere: notifiedFor(table.id, parties),
      waiting: waitingIds(parties),
    });
    if (!hold.ok) continue; // someone else just got it

    const now = Date.now();
    const result = await updatePartyStatus(
      slug,
      partyId,
      { status: "notified", tableId: table.id, fireOrder: (latest) => fireOrder(latest.preorder, restaurant.menu, parties, now, partyId) },
      "waiting",
    );
    if (result.ok) return { ok: true, party: result.party };
    // Called for another table at the same moment, or gone: give this one back.
    const latest = await getParty(slug, partyId);
    if (latest?.status !== "notified" || latest.tableId !== table.id) {
      await updateTable(restaurant, table.id, { kind: "release", partyId });
    }
    return latest?.status === "notified" ? { ok: true, party: latest } : { ok: false, reason: result.reason };
  }
  return { ok: false, reason: "no_table" };
}
