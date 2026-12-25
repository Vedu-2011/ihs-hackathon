// Asks one plain LLM how long each guest will wait. One call per guest, no tools, no examples. The plan is docs/WAIT-BASELINES.md.
// node e2e/long-night/ask-llm.mjs hello                  one tiny call that is not a guest, to see that the key works
// node e2e/long-night/ask-llm.mjs practice               guests of throwaway seed 900, to try the format
// node e2e/long-night/ask-llm.mjs test seed-11 ...       refuses unless the plan, prompt and code are committed and pushed
// Needs ANTHROPIC_API_KEY. Every reply is saved as it lands. Run it again and it carries on where it stopped.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { answerIn, at, random, realWait, toldARange } from "./baselines.mjs";

const MODEL = "claude-sonnet-5-6", EFFORT = process.env.TRY_EFFORT ?? "medium", MAX_TOKENS = 3000;
const USD_IN = 2 / 1e6, USD_OUT = 10 / 1e6; // list price per token, Dec 2026
const CAP = 1.95; // everything this script ever spends, practice included. The job's cap is $2
const MOST = 240, PICK_SEED = 300, AT_ONCE = 4; // 240 fits under the cap at the $0.0072 a call seen in practice
const FROZEN = ["docs/WAIT-BASELINES.md", "e2e/long-night/wait-prompt.txt", "e2e/long-night/ask-llm.mjs", "e2e/long-night/baselines.mjs", "e2e/long-night/night.run.ts"];
const PRACTICE = "results/llm-practice.jsonl", TEST = "results/llm-seeds-11-15.jsonl";

const lines = (file) => (existsSync(at(file)) ? readFileSync(at(file), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const spent = () => [...lines(PRACTICE), ...lines(TEST)].reduce((sum, r) => sum + r.usd, 0);

const list = (minutes) => minutes.map((m) => Math.round(m)).join(", ");
export function promptFor({ size, room }) {
  const taken = room.fitTaken.length, other = room.fit - room.fitFree - taken;
  const values = {
    size, place: room.place, ahead: room.ahead, tables: room.tables, fit: room.fit, free: room.fitFree, taken, other,
    takenAgo: taken ? ` (the guests there sat down ${list(room.fitTaken)} minutes ago)` : "",
    seatedAgo: room.seatedAgo.length ? `The last ${room.seatedAgo.length} parties seated anywhere in the restaurant sat down ${list(room.seatedAgo)} minutes ago.` : "Nobody has been seated yet tonight.",
  };
  return readFileSync(at("wait-prompt.txt"), "utf8").trim().replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
}

async function call(prompt) {
  const request = { model: MODEL, max_tokens: MAX_TOKENS, output_config: { effort: EFFORT }, messages: [{ role: "user", content: prompt }] };
  for (let lost = 0; ; lost++) {
    const started = performance.now();
    let why;
    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "content-type": "application/json", "anthropic-version": "2023-06-01", "x-api-key": process.env.ANTHROPIC_API_KEY }, body: JSON.stringify(request),
      });
      const body = await response.json();
      if (response.ok) return { body, ms: Math.round(performance.now() - started), lost };
      why = `HTTP ${response.status} ${body.error?.type}: ${body.error?.message}`;
      if (response.status < 500 && ![408, 429].includes(response.status)) throw Object.assign(new Error(why), { final: true });
    } catch (error) {
      if (error.final) throw error;
      why ??= error.name;
    }
    console.log(`  lost: ${why}`);
    if (lost >= 5) throw new Error("6 tries lost, stopping");
    await new Promise((resolve) => setTimeout(resolve, 5000 * (lost + 1)));
  }
}

let flying = 0;
async function ask(file, id, prompt, extra = {}) {
  const most = prompt.length * USD_IN + MAX_TOKENS * USD_OUT;
  if (spent() + flying + most > CAP) return false; // never start a call that could pass the cap
  flying += most;
  try {
    const askedAt = new Date().toISOString();
    const { body, ms, lost } = await call(prompt);
    const text = body.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const usd = body.usage.input_tokens * USD_IN + body.usage.output_tokens * USD_OUT;
    const row = { id, askedAt, model: body.model, effort: EFFORT, stop: body.stop_reason, answer: answerIn(text), text, tokensIn: body.usage.input_tokens, tokensOut: body.usage.output_tokens, usd: Number(usd.toFixed(6)), ms, lost, prompt, ...extra };
    appendFileSync(at(file), `${JSON.stringify(row)}\n`);
    console.log(`${id}: ${row.answer} (${row.tokensOut} tokens, $${row.usd}, ${ms} ms, ${row.stop})`);
    return true;
  } finally {
    flying -= most;
  }
}

// Guests whose real wait is known, shuffled by a fixed seed. The first MOST of them are asked about, in this order.
export function pick(guests) {
  const deck = guests.filter((g) => realWait(g) !== null), rnd = random(PICK_SEED);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, MOST);
}

const [what, ...files] = process.argv.slice(2);
if (what === "hello") await ask(PRACTICE, "hello", "Reply with the word hello.");
else {
  let guests, file = PRACTICE, extra = {};
  if (what === "practice") guests = pick(toldARange(["seed-900"])).slice(0, Number(files[0] ?? 8));
  else if (what === "test") {
    const git = (...args) => execFileSync("git", args, { encoding: "utf8", cwd: at(".") }).trim();
    const top = git("rev-parse", "--show-toplevel");
    if (git("-C", top, "status", "--porcelain", "--", ...FROZEN)) throw new Error("the plan, prompt or code changed since the commit");
    const planCommit = git("-C", top, "log", "-1", "--format=%H", "--", ...FROZEN);
    git("merge-base", "--is-ancestor", planCommit, "origin/wait-baselines");
    if (process.env.TRY_EFFORT) throw new Error("the effort is fixed in the plan");
    [guests, file, extra] = [pick(toldARange(files)), TEST, { planCommit }];
  } else throw new Error("hello, practice or test?");
  const done = new Set(lines(file).filter((r) => r.effort === EFFORT).map((r) => r.id));
  const todo = guests.filter((g) => !done.has(g.id));
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let g; (g = todo.shift()); ) if (!(await ask(file, g.id, promptFor(g), extra))) return void console.log("stopping: the next call could pass the cap");
  }));
}
console.log(`$${spent().toFixed(4)} spent in all`);
