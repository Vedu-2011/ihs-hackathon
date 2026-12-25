// A small local stand-in for Upstash's REST API: only the commands store.ts and its neighbours send.
// It is NOT a real Redis. It keeps its data while the app restarts, counts what it was asked and how
// much it sent back, and can fail on purpose (refuse a request, or do the work and lose the answer).

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

type Command = (string | number)[];
type Entry = { value: string; expiresAt: number | null };
// ok = normal · refuse = 400, nothing done · lose-answer = done, but the connection drops
export type Fault = "ok" | "refuse" | "lose-answer";

export type StandIn = {
  url: string;
  stats: { requests: number; commands: number; bytesOut: number };
  // Looked at for every request, before anything is done.
  onRequest: (commands: Command[]) => Fault;
  raw: { values: Map<string, Entry>; sets: Map<string, Map<string, number>>; setEnds: Map<string, number> };
  close: () => Promise<void>;
};

export async function startStandIn(now: () => number = Date.now, port = 0): Promise<StandIn> {
  const values = new Map<string, Entry>();
  const sets = new Map<string, Map<string, number>>();
  const setEnds = new Map<string, number>();
  const live = (key: string) => {
    const entry = values.get(key);
    if (entry?.expiresAt && entry.expiresAt <= now()) values.delete(key);
    return values.get(key);
  };
  // A list whose time is up is gone, like any other key.
  const liveSet = (key: string) => {
    if ((setEnds.get(key) ?? Infinity) <= now()) {
      sets.delete(key);
      setEnds.delete(key);
    }
    return sets.get(key);
  };
  const put = (key: string, value: string, seconds?: number) => {
    values.set(key, { value, expiresAt: seconds ? now() + seconds * 1000 : null });
  };

  // The three scripts in store.ts, told apart by the one command only they use.
  function script(text: string, key: string, args: string[]): number {
    if (text.includes("'INCR'")) {
      const entry = live(key);
      const n = Number(entry?.value ?? 0) + 1;
      if (entry) entry.value = String(n);
      else put(key, String(n), Number(args[0]));
      return n;
    }
    if (text.includes("'DECR'")) {
      const entry = live(key);
      if (!entry) return 0;
      entry.value = String(Number(entry.value) - 1);
      return Number(entry.value);
    }
    if (!text.includes("'GET'") || !text.includes("'SET'")) throw new Error("stand-in: unknown script");
    const current = live(key)?.value;
    if (current !== args[0] && !(current === undefined && args[0] === "")) return 0;
    // Like Redis: a plain SET forgets when the key was due to expire, unless it says KEEPTTL.
    const expiresAt = text.includes("'KEEPTTL'") ? (live(key)?.expiresAt ?? null) : null;
    values.set(key, { value: args[1], expiresAt });
    return 1;
  }

  function run([name, ...rest]: Command): unknown {
    const args = rest.map(String);
    switch (String(name).toUpperCase()) {
      case "GET":
        return live(args[0])?.value ?? null;
      case "MGET":
        return args.map((key) => live(key)?.value ?? null);
      case "SET": {
        const ex = args.findIndex((a, i) => i > 1 && a.toUpperCase() === "EX");
        if (args.some((a, i) => i > 1 && a.toUpperCase() === "NX") && live(args[0])) return null;
        put(args[0], args[1], ex > 0 ? Number(args[ex + 1]) : undefined);
        return "OK";
      }
      case "DEL":
        return args.filter((key) => values.delete(key)).length;
      case "ZADD": {
        const set = liveSet(args[0]) ?? new Map<string, number>();
        sets.set(args[0], set.set(args[2], Number(args[1])));
        return 1;
      }
      case "ZRANGE":
        return [...(liveSet(args[0]) ?? [])].filter(([, score]) => args[3]?.toUpperCase() !== "BYSCORE" || score >= Number(args[1])).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([member]) => member).slice(args[3] === undefined && Number(args[1]) < 0 ? Number(args[1]) : 0);
      case "ZREMRANGEBYSCORE": {
        const set = liveSet(args[0]);
        const old = [...(set ?? [])].filter(([, score]) => score >= Number(args[1]) && score <= Number(args[2]));
        old.forEach(([member]) => set!.delete(member));
        return old.length;
      }
      // Only for the lists (sorted sets): the time is kept in setEnds.
      case "EXPIRE":
        if (!liveSet(args[0])) return 0;
        setEnds.set(args[0], now() + Number(args[1]) * 1000);
        return 1;
      case "EXPIREAT": {
        const entry = live(args[0]);
        if (!entry || (args[2]?.toUpperCase() === "NX" && entry.expiresAt)) return 0;
        entry.expiresAt = Number(args[1]) * 1000;
        return 1;
      }
      // Hands out a few keys at a time, like the real one.
      case "SCAN": {
        const wanted = args[args.findIndex((a) => a.toUpperCase() === "MATCH") + 1].replace(/\*$/, "");
        const keys = [...values.keys()].filter((key) => live(key));
        const from = Number(args[0]);
        const to = from + 7;
        return [to >= keys.length ? "0" : String(to), keys.slice(from, to).filter((key) => key.startsWith(wanted))];
      }
      case "ZREM":
        return args.slice(1).filter((member) => liveSet(args[0])?.delete(member)).length;
      case "EVAL":
        return script(args[0], args[2], args.slice(2 + Number(args[1])));
      default:
        throw new Error(`stand-in: unknown command ${name}`);
    }
  }

  const encode = (value: unknown): unknown =>
    Array.isArray(value) ? value.map(encode) : typeof value === "string" && value !== "OK" ? Buffer.from(value).toString("base64") : value;

  const standIn = { stats: { requests: 0, commands: 0, bytesOut: 0 }, onRequest: () => "ok", raw: { values, sets, setEnds } } as unknown as StandIn;

  const server: Server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString());
      const piped = request.url?.endsWith("/pipeline") ?? false;
      const commands: Command[] = piped ? body : [body];
      const fault = standIn.onRequest(commands);
      standIn.stats.requests++;
      if (fault === "refuse") {
        response.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "ERR refused by the stand-in" }));
        return;
      }
      standIn.stats.commands += commands.length;
      const base64 = request.headers["upstash-encoding"] === "base64";
      const answers = commands.map((command) => {
        try {
          const result = run(command);
          return { result: base64 ? encode(result) : result };
        } catch (error) {
          return { error: String(error) };
        }
      });
      if (fault === "lose-answer") {
        request.socket.destroy();
        return;
      }
      const text = JSON.stringify(piped ? answers : answers[0]);
      standIn.stats.bytesOut += Buffer.byteLength(text);
      response.writeHead(200, { "Content-Type": "application/json" }).end(text);
    });
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  standIn.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  standIn.close = () =>
    new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  return standIn;
}
