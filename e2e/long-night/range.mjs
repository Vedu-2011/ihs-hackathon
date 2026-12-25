// How often the real wait fell inside the range the guest was told. The rules are frozen in docs/WRONG-WAIT.md.
// node e2e/long-night/range.mjs seed-1 seed-2 ...   Simulated guests only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const FREE_MINUTES = 5; // "a table is free" holds if they are called within this many minutes
const middle = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length === 0 ? null : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

// Joined until called. Walk-ins sat straight down were never called, so until seated. Null = never got a table.
const realWait = (g) => g.called ?? g.seated;

// One guest: "inside", "sooner", "over", or "unknown" when they left before it could be known.
export function verdict(g, slack = 0) {
  const top = g.quote.free ? FREE_MINUTES : g.quote.high + slack;
  const real = realWait(g);
  if (real !== null) return real > top ? "over" : !g.quote.free && real < g.quote.low ? "sooner" : "inside";
  return g.left != null && g.left > top ? "over" : "unknown";
}

export function measure(all, slack = 0) {
  const joined = all.filter((g) => g.quote && g.joined !== null);
  const count = (set) => {
    const n = { told: set.length, inside: 0, sooner: 0, over: 0, unknown: 0 };
    for (const g of set) n[verdict(g, slack)]++;
    // Minutes past the top, for guests who did get a table in the end.
    const past = set.filter((g) => realWait(g) !== null && verdict(g, slack) === "over").map((g) => realWait(g) - (g.quote.free ? FREE_MINUTES : g.quote.high));
    return { ...n, middleOverrun: middle(past), worstOverrun: past.length ? Math.max(...past) : null };
  };
  return { ranges: count(joined.filter((g) => !g.quote.free)), free: count(joined.filter((g) => g.quote.free)) };
}

// The range on the page the moment a guest passed the top of the first one: did that one hold?
export function secondRange(all) {
  const n = { shown: 0, inside: 0, sooner: 0, over: 0, unknown: 0 };
  for (const g of all.filter((x) => x.overAt)) {
    n.shown++;
    const since = (minutes) => (minutes == null ? null : minutes - g.overAt.waited);
    n[verdict({ quote: g.overAt, called: since(realWait(g)), seated: null, left: since(g.left) }, 1)]++;
  }
  return n;
}

// Made-up guests with answers worked out by hand, checked before every use.
const g = (low, high, called, extra = {}) => ({ joined: 1, quote: { low, high, free: false }, called, seated: null, left: null, ...extra });
const hand = [
  g(10, 20, 10), g(10, 20, 20), g(10, 20, 9.9), g(10, 20, 20.5), g(10, 20, 32), g(10, 20, null, { seated: 26 }),
  g(10, 20, null, { left: 21 }), g(10, 20, null, { left: 15 }), g(10, 20, null), g(10, 20, 15, { joined: null }),
  { joined: 1, quote: { low: 1, high: 1, free: true }, called: 5, seated: null }, { joined: 1, quote: { low: 1, high: 1, free: true }, called: 8, seated: null },
];
assert.deepEqual(measure(hand), {
  ranges: { told: 9, inside: 2, sooner: 1, over: 4, unknown: 2, middleOverrun: 6, worstOverrun: 12 },
  free: { told: 2, inside: 1, sooner: 0, over: 1, unknown: 0, middleOverrun: 3, worstOverrun: 3 },
});
assert.equal(measure(hand, 1).ranges.over, 2); // 20.5 and "left at 21" are within the extra minute
assert.deepEqual(secondRange([g(10, 20, 30, { overAt: { waited: 20.5, low: 5, high: 9, free: false } }), g(10, 20, 22, { overAt: { waited: 20.5, low: 5, high: 9, free: false } })]), { shown: 2, inside: 1, sooner: 1, over: 0, unknown: 0 });

const files = process.argv.slice(2);
const read = (file) => JSON.parse(readFileSync(new URL(`results/${file}.json`, import.meta.url), "utf8")).guests;
const pct = (n, of) => `${n} (${of ? Math.round((100 * n) / of) : 0}%)`;
const min = (n) => (n === null ? "-" : `${n.toFixed(1)} min`);
function print(name, r) {
  console.log(`${name}: told ${r.told} | inside ${pct(r.inside, r.told)} | sooner ${pct(r.sooner, r.told)} | over ${pct(r.over, r.told)} | unknown ${pct(r.unknown, r.told)} | middle overrun ${min(r.middleOverrun)} | worst ${min(r.worstOverrun)}`);
}
function report(name, guests) {
  console.log(`\n${name}: ${guests.length} simulated parties`);
  print("  told a range", measure(guests).ranges);
  print("    with 1 minute of slack", measure(guests, 1).ranges);
  print("    phone guests only", measure(guests.filter((x) => !x.walkIn)).ranges);
  print("    fewer than 2 seatings to go on", measure(guests.filter((x) => x.seatedBefore < 2)).ranges);
  print("  told a table is free", measure(guests).free);
  if (guests.some((x) => x.overAt)) {
    for (const [what, set] of [["after a range", guests.filter((x) => !x.quote?.free)], ["after 'a table is free'", guests.filter((x) => x.quote?.free)]]) {
      const s = secondRange(set);
      console.log(`  range on the page on passing the top, ${what}: ${s.shown} | inside ${pct(s.inside, s.shown)} | sooner ${pct(s.sooner, s.shown)} | over ${pct(s.over, s.shown)} | unknown ${pct(s.unknown, s.shown)}`);
    }
  }
}
for (const file of files) report(file, read(file));
if (files.length > 1) report("ALL", files.flatMap(read));
