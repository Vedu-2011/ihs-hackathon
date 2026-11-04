// Every protected API route × every role, called through the real route handlers with the
// in-memory store. Staff → staff screen only; host → host + staff; owner → everything.

import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Role } from "./roles";

const PINS: Record<Role, string> = { staff: "482915", host: "713206", owner: "359148" };
const SLUG = "demo";
const BASE = `http://localhost/api/r/${SLUG}`;

type Caller = Role | "no PIN" | "wrong PIN";
type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

let store: typeof import("./store");
const handlers: Record<string, Handler> = {};

beforeAll(async () => {
  for (const name of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
    vi.stubEnv(name, "");
  }
  vi.stubEnv("HOST_PIN", PINS.host);
  vi.stubEnv("STAFF_PIN", PINS.staff);
  vi.stubEnv("OWNER_PIN", PINS.owner);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  store = await import("./store");
  const load = async (name: string, mod: Promise<Record<string, unknown>>, method: "GET" | "POST") => {
    handlers[name] = (await mod)[method] as Handler;
  };
  await Promise.all([
    load("session", import("@/app/api/r/[slug]/session/route"), "GET"),
    load("tables", import("@/app/api/r/[slug]/tables/route"), "GET"),
    load("table action", import("@/app/api/r/[slug]/tables/[tableId]/route"), "POST"),
    load("queue", import("@/app/api/r/[slug]/queue/route"), "GET"),
    load("notify", import("@/app/api/r/[slug]/parties/[id]/notify/route"), "POST"),
    load("seat", import("@/app/api/r/[slug]/parties/[id]/seat/route"), "POST"),
    load("remove", import("@/app/api/r/[slug]/parties/[id]/remove/route"), "POST"),
    load("no-show", import("@/app/api/r/[slug]/parties/[id]/no-show/route"), "POST"),
    load("insights", import("@/app/api/r/[slug]/insights/route"), "GET"),
    load("reset", import("@/app/api/r/[slug]/reset/route"), "POST"),
    load("sample guests", import("@/app/api/r/[slug]/sample-guests/route"), "POST"),
    load("join", import("@/app/api/r/[slug]/parties/route"), "POST"),
    load("status", import("@/app/api/r/[slug]/parties/[id]/route"), "GET"),
    load("leave", import("@/app/api/r/[slug]/parties/[id]/leave/route"), "POST"),
    load("preorder", import("@/app/api/r/[slug]/parties/[id]/preorder/route"), "POST"),
    load("wait", import("@/app/api/r/[slug]/wait/route"), "GET"),
  ]);
});

function headersFor(caller: Caller): HeadersInit {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (caller === "wrong PIN") headers["x-host-pin"] = "000000";
  else if (caller !== "no PIN") headers["x-host-pin"] = PINS[caller];
  return headers;
}

// A fresh waiting party, so every call has something real to act on.
async function newParty(size = 2) {
  return store.createParty(SLUG, "Test", size, 6);
}

type Route = {
  name: string;
  allowed: Role[];
  call: (caller: Caller) => Promise<Response>;
};

const ALL: Role[] = ["staff", "host", "owner"];
const HOST_UP: Role[] = ["host", "owner"];
const OWNER: Role[] = ["owner"];

async function call(name: string, caller: Caller, path: string, params: Record<string, string>, body?: unknown) {
  const method = body === undefined && ["session", "tables", "queue", "insights", "status", "wait"].includes(name) ? "GET" : "POST";
  const request = new Request(`${BASE}${path}`, {
    method,
    headers: headersFor(caller),
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  return handlers[name](request, { params: Promise.resolve({ slug: SLUG, ...params }) });
}

const PROTECTED: Route[] = [
  { name: "session", allowed: ALL, call: (c) => call("session", c, "/session", {}) },
  { name: "tables", allowed: ALL, call: (c) => call("tables", c, "/tables", {}) },
  { name: "table action", allowed: ALL, call: (c) => call("table action", c, "/tables/T6", { tableId: "T6" }, { action: "clean" }) },
  { name: "queue", allowed: HOST_UP, call: (c) => call("queue", c, "/queue", {}) },
  {
    name: "notify",
    allowed: HOST_UP,
    call: async (c) => call("notify", c, "/parties/x/notify", { id: (await newParty()).id }, {}),
  },
  { name: "seat", allowed: HOST_UP, call: async (c) => call("seat", c, "/parties/x/seat", { id: (await newParty()).id }, {}) },
  { name: "remove", allowed: HOST_UP, call: async (c) => call("remove", c, "/parties/x/remove", { id: (await newParty()).id }, {}) },
  {
    name: "no-show",
    allowed: HOST_UP,
    call: async (c) => {
      const party = await newParty();
      await store.updatePartyStatus(SLUG, party.id, { status: "notified" });
      return call("no-show", c, "/parties/x/no-show", { id: party.id }, {});
    },
  },
  { name: "insights", allowed: OWNER, call: (c) => call("insights", c, "/insights", {}) },
  { name: "reset", allowed: OWNER, call: (c) => call("reset", c, "/reset", {}, {}) },
  { name: "sample guests", allowed: OWNER, call: (c) => call("sample guests", c, "/sample-guests", {}, {}) },
];

const CALLERS: Caller[] = ["no PIN", "wrong PIN", "staff", "host", "owner"];

describe.each(PROTECTED)("$name", (route) => {
  it.each(CALLERS)("as %s", async (caller) => {
    const response = await route.call(caller);
    const body = await response.json();
    if (caller === "no PIN" || caller === "wrong PIN") {
      expect(response.status).toBe(401);
      expect(body.error).toBe("That PIN didn't work. Please try again.");
    } else if (route.allowed.includes(caller)) {
      expect([401, 403, 500]).not.toContain(response.status);
    } else {
      expect(response.status).toBe(403);
      expect(body.error).toBe("This PIN can't open this screen.");
    }
  });
});

describe("session tells the PIN screen who you are", () => {
  it.each(["staff", "host", "owner"] as Role[])("%s PIN → %s", async (role) => {
    const response = await call("session", role, "/session", {});
    expect(await response.json()).toMatchObject({ role });
  });
});

describe("guest routes stay open (no PIN needed)", () => {
  it("join, status, pre-order, leave and wait all work without a PIN", async () => {
    const joined = await call("join", "no PIN", "/parties", {}, { name: "Guest", size: 2 });
    expect(joined.status).toBe(201);
    const { party } = await joined.json();
    expect((await call("status", "no PIN", `/parties/${party.id}`, { id: party.id })).status).toBe(200);
    const order = await call("preorder", "no PIN", `/parties/${party.id}/preorder`, { id: party.id }, {
      items: [{ itemId: "lemonade", qty: 1 }],
    });
    expect(order.status).toBe(200);
    expect((await call("wait", "no PIN", "/wait", {})).status).toBe(200);
    expect((await call("leave", "no PIN", `/parties/${party.id}/leave`, { id: party.id }, {})).status).toBe(200);
  });
});
