// The app's wait number against two simple rules and one plain LLM. The rules are frozen in docs/WAIT-BASELINES.md.
// node e2e/long-night/baselines.mjs seed-11 seed-12 ...   Offline, from the saved files. Simulated guests only.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const GUESS = 6; // minutes per place in line, the app's own starting guess
export const CLOSE = 5; // "close" is within this many minutes
const DRAWS = 10_000;
export const at = (path) => new URL(path, import.meta.url);

export const middle = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length === 0 ? null : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
export function random(seed) {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Joined until called. Walk-ins sat straight down were never called, so until seated. Null = never got a table.
export const realWait = (g) => g.called ?? g.seated;

// Every guest who joined, with a name that never changes ("seed-11#42") and the restaurant-night they belong to.
export const everyone = (files) =>
  files.flatMap((file) =>
    JSON.parse(readFileSync(at(`results/${file}.json`), "utf8"))
      .guests.map((g, i) => ({ ...g, id: `${file}#${i}`, night: `${file} ${g.place}` }))
      .filter((g) => g.joined !== null),
  );
// The ones scored here: told a range, not "a table is free".
export const toldARange = (files) => everyone(files).filter((g) => g.quote && !g.quote.free);

// Each guess, in minutes, from what was known when the guest joined.
export const RULES = {
  "the app": (g) => g.quotedMid,
  "6 minutes x place in line": (g) => GUESS * g.room.place,
  "middle wait of the last 5 called": (g) => (g.room.lastWaits.length >= 5 ? middle(g.room.lastWaits.slice(0, 5)) : GUESS * g.room.place),
};

// The last "ANSWER: 12" in a reply. Null = no usable number.
export function answerIn(text) {
  const found = [...text.matchAll(/ANSWER:\s*\**\s*<?\s*(\d+(?:\.\d+)?)/gi)].pop();
  return found ? Number(found[1]) : null;
}

// rows: { night, miss }. A guess with no number is a miss of Infinity: never close, and past every real miss.
const score = (rows) => ({ middleMiss: middle(rows.map((r) => r.miss)), close: rows.filter((r) => r.miss <= CLOSE).length / rows.length });

// Whole restaurant-nights are drawn, with everyone in them. Every guess is scored on the same draws, so the gaps are paired.
export function compare(guests, rules, draws = DRAWS) {
  const names = Object.keys(rules);
  const nights = [...new Set(guests.map((g) => g.night))];
  const rowsOf = Object.fromEntries(names.map((n) => [n, nights.map((night) => guests.filter((g) => g.night === night).map((g) => {
    const guess = rules[n](g);
    return { night, miss: guess === null ? Infinity : Math.abs(guess - realWait(g)) };
  }))]));
  const rnd = random(20261225);
  const seen = Object.fromEntries(names.map((n) => [n, { middleMiss: [], close: [], missGap: [], closeGap: [] }]));
  for (let d = 0; d < draws; d++) {
    const picked = nights.map(() => Math.floor(rnd() * nights.length));
    const got = names.map((n) => score(picked.flatMap((i) => rowsOf[n][i])));
    names.forEach((n, i) => {
      seen[n].middleMiss.push(got[i].middleMiss);
      seen[n].close.push(got[i].close);
      seen[n].missGap.push(got[0].middleMiss - got[i].middleMiss); // above 0: the app misses by more
      seen[n].closeGap.push(got[0].close - got[i].close); // below 0: the app is close less often
    });
  }
  const range = (list) => { const s = list.sort((a, b) => a - b); return [s[Math.floor(s.length * 0.025)], s[Math.ceil(s.length * 0.975) - 1]]; };
  return Object.fromEntries(names.map((n) => {
    const s = score(rowsOf[n].flat());
    return [n, { ...s, middleMissRange: range(seen[n].middleMiss), closeRange: range(seen[n].close), missGapRange: range(seen[n].missGap), closeGapRange: range(seen[n].closeGap) }];
  }));
}

// Why the app's number was more than CLOSE minutes off. First reason that fits, in this order.
export const REASONS = ["too few seatings to go on", "big party", "parties ahead gave up", "tables came free faster than the last 5 seatings", "tables came free slower than the last 5 seatings", "called out of turn", "other"];
export function reason(g, joined) {
  const real = realWait(g);
  const { place, seatedAgo } = g.room;
  if (Math.abs(g.quotedMid - real) <= CLOSE) return null;
  if (seatedAgo.length < 5) return REASONS[0];
  if (g.size >= 5) return REASONS[1];
  const end = g.joined + real;
  const others = joined.filter((o) => o.night === g.night && o.id !== g.id);
  const perPlace = g.quotedMid / place;
  const fixes = (guess) => Math.abs(guess - real) <= CLOSE;
  const gaveUp = others.filter((o) => o.joined <= g.joined && realWait(o) === null && o.left != null && o.joined + o.left > g.joined && o.joined + o.left <= end).length;
  if (gaveUp > 0 && fixes(perPlace * (place - gaveUp))) return REASONS[2];
  // Parties called (or sat down) while this one waited, this one included.
  const turns = 1 + others.filter((o) => realWait(o) !== null && o.joined + realWait(o) > g.joined && o.joined + realWait(o) < end).length;
  if (fixes((place * real) / turns)) return real < g.quotedMid ? REASONS[3] : REASONS[4];
  if (fixes(perPlace * turns)) return REASONS[5];
  return REASONS[6];
}

// Made-up guests with answers worked out by hand, checked before every use.
const h = (night, id, quotedMid, place, lastWaits, called, extra = {}) => ({ night, id, joined: 0, size: 2, quotedMid, called, seated: null, left: null, room: { place, lastWaits, seatedAgo: [1, 2, 3, 4, 5] }, ...extra });
const hand = [
  h("A", "a1", 10, 2, [4, 6, 8, 10, 12], 9), // app misses by 1, 6 x 2 = 12 by 3, the last five say 8: by 1
  h("A", "a2", 20, 3, [5], 27), // app by 7, 6 x 3 = 18 by 9, only one wait to go on so 18 again: by 9
  h("B", "b1", 15, 4, [20, 22, 24, 26, 28], null, { seated: 18 }), // app by 3, 24 by 6, 24 by 6
  h("B", "b2", 30, 1, [1, 2, 3, 4, 50], 25), // app by 5 (still close), 6 by 19, 3 by 22
];
const llmSays = { a1: 9, a2: null, b1: 18, b2: 24 }; // off by 0, no number, off by 0, off by 1
{
  const got = compare(hand, { ...RULES, llm: (g) => llmSays[g.id] }, 400);
  const [app, six, last] = Object.values(got);
  // Two nights: a draw is A twice, B twice or one of each, so the ranges run between the score of A alone and of B alone.
  assert.deepEqual(app, { middleMiss: 4, close: 0.75, middleMissRange: [4, 4], closeRange: [0.5, 1], missGapRange: [0, 0], closeGapRange: [0, 0] });
  assert.deepEqual(six, { middleMiss: 7.5, close: 0.25, middleMissRange: [6, 12.5], closeRange: [0, 0.5], missGapRange: [-8.5, -2], closeGapRange: [0, 1] });
  assert.deepEqual([last.middleMiss, last.close, got.llm.middleMiss, got.llm.close], [7.5, 0.25, 0.5, 0.75]);
  assert.deepEqual(["12 or so. ANSWER: 14", "ANSWER: 3 no, **ANSWER:** 22.5 minutes", "About 20 minutes"].map(answerIn), [14, 22.5, null]);
  // Told 40 at place 4, called at 22 after two parties ahead walked out: 2 places x 10 = 20, so that explains it.
  const walkedOut = ["x", "y"].map((id) => h("A", id, 1, 1, [], null, { left: 10 }));
  const between = h("A", "z", 1, 1, [], 5);
  const why = (g, others = []) => reason(g, [g, ...others]);
  assert.deepEqual([
    why(h("A", "g", 10, 2, [], 14)),
    why(h("A", "g", 10, 2, [], 30, { room: { place: 2, seatedAgo: [1] } })),
    why(h("A", "g", 10, 2, [], 30, { size: 5 })),
    why(h("A", "g", 40, 4, [], 22), walkedOut),
    why(h("A", "g", 20, 2, [], 10), [between]),
    why(h("A", "g", 20, 2, [], 30), [between]),
    why(h("A", "g", 30, 5, [], 6)),
    why(h("A", "g", 30, 5, [], 20), [between]),
  ], [null, ...REASONS]);
}

const n1 = (n) => (n === Infinity ? "no number" : n.toFixed(1));
const pct = (n) => `${Math.round(100 * n)}%`;
const total = (list) => list.reduce((a, b) => a + b, 0);
const times = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return `${s.length} | middle ${Math.round(middle(s))} ms | 95th ${Math.round(s[Math.ceil(s.length * 0.95) - 1])} ms | slowest ${Math.round(s.at(-1))} ms`;
};

function print(guests, rules) {
  for (const [name, r] of Object.entries(compare(guests, rules))) {
    const late = guests.filter((g) => rules[name](g) !== null).map((g) => realWait(g) - rules[name](g)); // above 0: they waited longer than the guess
    console.log(`  ${name}: middle miss ${n1(r.middleMiss)} min (${r.middleMissRange.map(n1).join(" to ")}) | within ${CLOSE} min ${pct(r.close)} (${r.closeRange.map(pct).join(" to ")}) | waited over ${CLOSE} min longer than it said ${late.filter((x) => x > CLOSE).length}, shorter ${late.filter((x) => x < -CLOSE).length}`);
    if (name !== Object.keys(rules)[0]) console.log(`      the app minus this: middle miss ${r.missGapRange.map(n1).join(" to ")} min, share within ${CLOSE} min ${r.closeGapRange.map((x) => Math.round(100 * x)).join(" to ")} points`);
  }
}

function main(files) {
  const nights = files.map((f) => JSON.parse(readFileSync(at(`results/${f}.json`), "utf8")));
  const joined = everyone(files), told = toldARange(files);
  const known = told.filter((g) => realWait(g) !== null), gone = told.filter((g) => realWait(g) === null);
  console.log(`${files.join(", ")}: ${joined.length} simulated parties joined, ${told.length} were told a range, on ${new Set(told.map((g) => g.night)).size} restaurant-nights`);
  console.log(`  real wait known: ${known.length} | left before being called: ${gone.length}`);
  for (const [name, rule] of Object.entries(RULES)) console.log(`    of those who left, already more than ${CLOSE} min past the guess, ${name}: ${gone.filter((g) => g.left !== null && g.left > rule(g) + CLOSE).length}`);

  console.log("\nEveryone whose real wait is known");
  print(known, RULES);
  print(known, { "check, the app's middle a moment before joining": (g) => g.quote.mid });

  const file = at(files[0] === "seed-900" ? "results/llm-practice.jsonl" : "results/llm-seeds-11-15.jsonl");
  const replies = new Map((existsSync(file) ? readFileSync(file, "utf8").trim().split("\n") : []).map((l) => JSON.parse(l)).map((r) => [r.id, r]));
  const asked = known.filter((g) => replies.has(g.id));
  if (asked.length === 0) console.log("\nPlain LLM: not run");
  else {
    const rows = asked.map((g) => replies.get(g.id));
    console.log(`\nThe ${asked.length} guests the plain LLM was asked about (${rows[0].model}, ${rows[0].effort} effort)`);
    console.log(`  no number in the reply: ${rows.filter((r) => r.answer === null).length} | $${total(rows.map((r) => r.usd)).toFixed(4)} | ${total(rows.map((r) => r.tokensIn))} tokens in, ${total(rows.map((r) => r.tokensOut))} out`);
    console.log(`  reply time: ${times(rows.map((r) => r.ms))}`);
    print(asked, { ...RULES, "plain LLM": (g) => replies.get(g.id).answer });
  }

  const missed = known.map((g) => ({ g, why: reason(g, joined), miss: Math.abs(g.quotedMid - realWait(g)) })).filter((m) => m.why !== null);
  console.log(`\nWhy the app was more than ${CLOSE} min off: ${missed.length} of ${known.length}`);
  for (const why of REASONS) {
    const some = missed.filter((m) => m.why === why).sort((a, b) => a.miss - b.miss);
    const g = some[Math.floor((some.length - 1) / 2)]?.g; // the middle miss, so the example is a usual one
    console.log(`  ${why}: ${some.length}${g ? ` | ${g.id}, ${g.place}, party of ${g.size}, number ${g.room.place} in line, told ${g.quote.low} to ${g.quote.high} min (middle ${g.quotedMid}), waited ${n1(realWait(g))}` : ""}`);
  }

  const byRoute = {};
  for (const night of nights) for (const [route, list] of Object.entries(night.requestMs)) (byRoute[route] ??= []).push(...list);
  const of = (start) => Object.keys(byRoute).filter((r) => r.startsWith(start)).flatMap((r) => byRoute[r]);
  console.log("\nRequest times");
  for (const [name, list] of [["all", of("")], ["reads", of("GET")], ["writes", of("POST")], ...Object.entries(byRoute)]) console.log(`  ${name}: ${times(list)}`);
  nights.forEach(({ machine: m, requests, problems }, i) => console.log(`  ${files[i]}: ${m.chip}, ${m.cores} cores, load ${m.loadAtStart.toFixed(1)} to ${m.loadAtEnd.toFixed(1)}, ${requests} requests, ${problems.length} problems`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
