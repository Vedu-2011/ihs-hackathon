// Quoted waits next to the real ones, from the saved nights: node e2e/long-night/compare.mjs 1 2 3 4 5
// or by file name: node e2e/long-night/compare.mjs release-seed-1 release-seed-2
import { readFileSync } from "node:fs";
const guests = process.argv.slice(2).flatMap((seed) => JSON.parse(readFileSync(new URL(`results/${/^\d+$/.test(seed) ? `seed-${seed}` : seed}.json`, import.meta.url), "utf8")).guests);
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const pct = (a, test) => `${Math.round((100 * a.filter(test).length) / a.length)}%`;
const f = (n) => n.toFixed(1);
function row(name, set, until) {
  const g = set.filter((x) => x.quote && x[until] !== null);
  if (!g.length) return;
  const real = (x) => x[until];
  console.log([name, g.length, f(mid(g.map((x) => x.quotedMid))), f(mid(g.map(real))), f(mid(g.map((x) => Math.abs(real(x) - x.quotedMid)))),
    pct(g, (x) => Math.abs(real(x) - x.quotedMid) <= 5), pct(g, (x) => real(x) < x.quote.low), pct(g, (x) => real(x) >= x.quote.low && real(x) <= x.quote.high + 1),
    pct(g, (x) => real(x) > x.quote.high + 1), pct(g, (x) => real(x) > x.quotedMid + 10)].join(" | "));
}
console.log("group | parties | median quote | median real | median miss | within 5 | sooner than range | in range (+1 min) | later than range | over 10 min late");
for (const until of ["called", "seated"]) {
  console.log(`-- until ${until}`);
  row("everyone", guests, until);
  row("told 'table is free'", guests.filter((g) => g.quote?.free), until);
  const waited = guests.filter((g) => g.quote && !g.quote.free);
  row("told a wait", waited, until);
  for (const [n, lo, hi] of [["quote 0-15", 0, 15], ["quote 16-30", 16, 30], ["quote 31+", 31, 999]]) row(n, waited.filter((g) => g.quotedMid >= lo && g.quotedMid <= hi), until);
  for (const place of ["Small", "Medium", "Large"]) row(place, waited.filter((g) => g.place === place), until);
  for (const [n, sizes] of [["1-2 people", [1, 2]], ["3-4 people", [3, 4]], ["5+ people", [5, 6, 7, 8]]]) row(n, waited.filter((g) => sizes.includes(g.size)), until);
}
const over = guests.filter((g) => g.passedOver > 0 && g.called !== null);
console.log("passed over at least once:", over.length, "of", guests.filter((g) => g.called !== null).length, "called; most:", Math.max(0, ...guests.map((g) => g.passedOver)));
const ends = {}; for (const g of guests) ends[g.end] = (ends[g.end] ?? 0) + 1; console.log(guests.length, "parties", JSON.stringify(ends));
