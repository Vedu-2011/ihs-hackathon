// Extra looks at seeds 11 to 15, written AFTER the result was known because a review asked for them. Not part of the frozen plan.
// node e2e/long-night/baselines-extra.mjs
import { readFileSync } from "node:fs";
import { RULES, at, compare, everyone, middle, realWait, reason, toldARange } from "./baselines.mjs";

const files = [11, 12, 13, 14, 15].map((s) => `seed-${s}`);
const told = toldARange(files), known = told.filter((g) => realWait(g) !== null), gone = told.filter((g) => realWait(g) === null);
const APP = "the app", LAST = "middle wait of the last 5 called";
const two = { [APP]: RULES[APP], [LAST]: RULES[LAST] };
function show(name, guests) {
  const got = compare(guests, two), a = got[APP], l = got[LAST], f = (n) => n.toFixed(2), p = (n) => (100 * n).toFixed(1);
  console.log(`${name} (${guests.length}): app ${f(a.middleMiss)} min, ${p(a.close)}% | last 5 ${f(l.middleMiss)} min, ${p(l.close)}% | app minus last 5: ${l.missGapRange.map(f).join(" to ")} min, ${l.closeGapRange.map(p).join(" to ")} points`);
}
show("known waits", known);

console.log(`\nThe ${gone.length} who left first, no time saved for ${gone.filter((g) => g.left === null).length}`);
const withWait = (wait) => [...known, ...gone.map((g) => ({ ...g, called: wait(g) }))];
show("  as if called the moment they left", withWait((g) => g.left));
show("  as if called when it suits the app best", withWait((g) => Math.max(g.left, g.quotedMid)));

const all = files.flatMap((f) => JSON.parse(readFileSync(at(`results/${f}.json`), "utf8")).guests);
const saw = all.filter((g) => g.quote && !g.quote.free), away = saw.filter((g) => g.joined === null);
console.log(`\n${all.length} parties came, ${saw.length} saw a range, ${away.length} of those never joined (${[...new Set(away.map((g) => g.end))].join(", ")})`);
console.log(`  middle of the range they saw: ${middle(away.map((g) => g.quote.mid))} min, against ${middle(known.map((g) => g.quote.mid))} for the ones scored`);

console.log("\nBy restaurant");
for (const place of ["Small", "Medium", "Large"]) show(`  ${place}`, known.filter((g) => g.place === place));
const nights = [...new Set(known.map((g) => g.night))].map((night) => {
  const on = known.filter((g) => g.night === night), miss = (rule) => middle(on.map((g) => Math.abs(rule(g) - realWait(g))));
  return miss(RULES[LAST]) - miss(RULES[APP]);
});
console.log(`  nights where the last 5 had the smaller middle miss: ${nights.filter((d) => d < 0).length} of ${nights.length}, the app: ${nights.filter((d) => d > 0).length}`);

const freed = known.filter((g) => g.quotedMid <= 1);
console.log(`\nSaw a range, but the server saved 1 minute or less: ${freed.length} (${freed.map((g) => g.id).join(", ")})`);
show("  without them", known.filter((g) => g.quotedMid > 1));

const joined = everyone(files), turn = known.filter((g) => reason(g, joined) === "called out of turn");
console.log(`\nCalled out of turn: ${turn.length}, sooner than the app said ${turn.filter((g) => realWait(g) < g.quotedMid).length}`);
const requests = files.map((f) => JSON.parse(readFileSync(at(`results/${f}.json`), "utf8")));
const sum = (list) => list.reduce((a, b) => a + b, 0);
console.log(`Requests counted ${sum(requests.map((n) => n.requests))}, timed ${sum(requests.map((n) => Object.values(n.requestMs).flat().length))}, refused ${sum(requests.map((n) => sum(Object.values(n.refused))))}`);
