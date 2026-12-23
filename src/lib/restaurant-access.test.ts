// PINs belong to ONE restaurant: a PIN from restaurant A never opens restaurant B (or the
// demo), the demo's env PINs never open a new restaurant, and wrong tries lock out per IP.

import { beforeAll, describe, expect, it, vi } from "vitest";
import { DEMO_RESTAURANT } from "./restaurants";
import type { Role } from "./roles";

const DEMO_PINS: Record<Role, string> = { staff: "482915", host: "713206", owner: "359148" };
const ROLES: Role[] = ["staff", "host", "owner"];

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Spot = { slug: string; pins: Record<Role, string> };

let store: typeof import("./store");
const handlers: Record<string, Handler> = {};
let a: Spot;
let b: Spot;

async function makeSpot(slug: string): Promise<Spot> {
  const { makePins, hashPins } = await import("./restaurant-pins");
  const { createRestaurant } = await import("./restaurant-store");
  const pins = makePins();
  const created = await createRestaurant({
    ...DEMO_RESTAURANT,
    slug,
    name: `Test Kitchen ${slug}`,
    createdAt: new Date().toISOString(),
    pins: await hashPins(pins),
  });
  expect(created).toBe(true);
  return { slug, pins };
}

beforeAll(async () => {
  vi.stubEnv("HOST_PIN", DEMO_PINS.host);
  vi.stubEnv("STAFF_PIN", DEMO_PINS.staff);
  vi.stubEnv("OWNER_PIN", DEMO_PINS.owner);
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
    load("walk-ins", import("@/app/api/r/[slug]/walk-ins/route"), "POST"),
    load("insights", import("@/app/api/r/[slug]/insights/route"), "GET"),
    load("reset", import("@/app/api/r/[slug]/reset/route"), "POST"),
    load("sample guests", import("@/app/api/r/[slug]/sample-guests/route"), "POST"),
  ]);
  const suffix = Date.now().toString(36);
  a = await makeSpot(`access-a-${suffix}`);
  b = await makeSpot(`access-b-${suffix}`);
});

let ipCounter = 0;
const freshIp = () => `10.9.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

async function call(name: string, slug: string, pin: string, ip = freshIp(), params: Record<string, string> = {}, cookie = "") {
  const method = ["session", "tables", "queue", "insights"].includes(name) ? "GET" : "POST";
  const request = new Request(`http://localhost/api/r/${slug}/${name}`, {
    method,
    headers: { "Content-Type": "application/json", "x-host-pin": pin, "x-forwarded-for": ip, ...(cookie ? { cookie } : {}) },
    body: method === "POST" ? JSON.stringify(name === "walk-ins" ? { name: "Walk-in", size: 2 } : name === "table action" ? { action: "clean" } : {}) : undefined,
  });
  return handlers[name](request, { params: Promise.resolve({ slug, ...params }) });
}

// Every protected route, with a real party / table to act on at that restaurant.
async function callRoute(name: string, slug: string, pin: string, ip?: string) {
  if (["notify", "seat", "remove", "no-show"].includes(name)) {
    const party = await store.createParty(slug, "Test", 2, 6);
    if (name === "no-show") await store.updatePartyStatus(slug, party.id, { status: "notified" });
    return call(name, slug, pin, ip, { id: party.id });
  }
  if (name === "table action") return call(name, slug, pin, ip, { tableId: "T1" });
  return call(name, slug, pin, ip);
}

const ROUTES = ["session", "tables", "table action", "queue", "notify", "seat", "remove", "no-show", "walk-ins", "insights", "reset", "sample guests"];

describe("a PIN only opens its own restaurant", () => {
  it.each(ROUTES)("%s: restaurant A's PINs and the demo PINs fail at restaurant B", async (route) => {
    for (const pin of [...ROLES.map((r) => a.pins[r]), ...ROLES.map((r) => DEMO_PINS[r])]) {
      const response = await callRoute(route, b.slug, pin);
      expect(response.status).toBe(401);
    }
  });

  it.each(ROUTES)("%s: restaurant B's PINs fail on the demo", async (route) => {
    for (const role of ROLES) {
      const response = await callRoute(route, "demo", b.pins[role]);
      expect(response.status).toBe(401);
    }
  });

  it("each restaurant's own PINs sign in with the right role", async () => {
    for (const spot of [a, b]) {
      for (const role of ROLES) {
        const response = await call("session", spot.slug, spot.pins[role]);
        expect(response.status).toBe(200);
        expect((await response.json()).role).toBe(role);
      }
    }
  });

  it("roles still apply inside a new restaurant", async () => {
    expect((await call("queue", a.slug, a.pins.staff)).status).toBe(403);
    expect((await call("queue", a.slug, a.pins.host)).status).toBe(200);
    expect((await call("insights", a.slug, a.pins.host)).status).toBe(403);
    expect((await call("insights", a.slug, a.pins.owner)).status).toBe(200);
  });

  it("the demo's env PINs still work on the demo", async () => {
    for (const role of ROLES) {
      const response = await call("session", "demo", DEMO_PINS[role]);
      expect((await response.json()).role).toBe(role);
    }
  });

  it("an unknown restaurant is a 404, not a PIN error", async () => {
    expect((await call("session", "no-such-place", a.pins.owner)).status).toBe(404);
  });
});

describe("sample tools and sample data are demo-only", () => {
  it("Reset demo and Add sample guests are refused for a real restaurant, even with its owner PIN", async () => {
    for (const route of ["reset", "sample guests"]) {
      const response = await call(route, a.slug, a.pins.owner);
      expect(response.status).toBe(403);
      expect((await response.json()).error).toBe("Sample tools only work on the demo restaurant.");
    }
    expect(await store.listParties(a.slug)).toEqual(expect.any(Array));
  });

  it("insights for a real restaurant never include the sample week", async () => {
    const response = await call("insights", b.slug, b.pins.owner);
    const body = await response.json();
    expect(body.sampleAllowed).toBe(false);
    expect(body.includeSample).toBe(false);
  });

  it("the demo still gets its sample week by default", async () => {
    const body = await (await call("insights", "demo", DEMO_PINS.owner)).json();
    expect(body).toMatchObject({ sampleAllowed: true, includeSample: true });
    expect(body.insights.parties).toBeGreaterThan(10);
  });
});

describe("wrong-PIN limit", () => {
  it("locks an IP out of one restaurant after 10 wrong tries, even for the right PIN", async () => {
    const ip = freshIp();
    for (let i = 0; i < 10; i++) {
      expect((await call("session", a.slug, "000000", ip)).status).toBe(401);
    }
    const locked = await call("session", a.slug, a.pins.owner, ip);
    expect(locked.status).toBe(429);
    expect((await locked.json()).error).toMatch(/Too many wrong PINs/);

    // Another IP at the same restaurant, and the same IP at another restaurant, are fine.
    expect((await call("session", a.slug, a.pins.owner, freshIp())).status).toBe(200);
    expect((await call("session", b.slug, b.pins.owner, ip)).status).toBe(200);
  });

  it("a right PIN or a missing PIN doesn't count as a wrong try", async () => {
    const ip = freshIp();
    for (let i = 0; i < 15; i++) {
      expect((await call("session", b.slug, b.pins.staff, ip)).status).toBe(200);
      expect((await call("session", b.slug, "", ip)).status).toBe(401);
    }
    expect((await call("session", b.slug, b.pins.owner, ip)).status).toBe(200);
  });

  it("never locks the demo (its PINs are shared openly)", async () => {
    const ip = freshIp();
    for (let i = 0; i < 15; i++) await call("session", "demo", "000000", ip);
    expect((await call("session", "demo", DEMO_PINS.host, ip)).status).toBe(200);
  });

  it("many wrong guesses sent at once still stop at the limit", async () => {
    const ip = freshIp();
    const wrong = b.pins.owner === "111111" ? "222222" : "111111";
    const answers = await Promise.all(Array.from({ length: 40 }, () => call("session", b.slug, wrong, ip)));
    expect(answers.filter((r) => r.status === 401)).toHaveLength(10);
    expect(answers.filter((r) => r.status === 429)).toHaveLength(30);
  });

});

describe("trusted devices (a guest on the same Wi-Fi can't lock out the host stand)", () => {
  const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";
  const lockOut = async (slug: string, ip: string) => {
    for (let i = 0; i < 10; i++) await call("session", slug, "000000", ip);
  };

  it("a device that already used a right PIN keeps working through a lockout", async () => {
    const ip = freshIp();
    const signIn = await call("session", a.slug, a.pins.host, ip);
    const cookie = cookieOf(signIn);
    expect(cookie).toMatch(new RegExp(`^ll_dev_${a.slug}=\\d+\\.`));
    expect(signIn.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Strict/);

    await lockOut(a.slug, ip);
    expect((await call("session", a.slug, a.pins.host, ip)).status).toBe(429);
    expect((await call("queue", a.slug, a.pins.host, ip, {}, cookie)).status).toBe(200);
    // A trusted device still needs the right PIN and the right role.
    expect((await call("queue", a.slug, "000000", ip, {}, cookie)).status).toBe(401);
    expect((await call("insights", a.slug, a.pins.host, ip, {}, cookie)).status).toBe(403);
  });

  it("a trusted device has its own wrong-PIN limit (a staff tablet can't guess the owner PIN forever)", async () => {
    const ip = freshIp();
    const cookie = cookieOf(await call("session", b.slug, b.pins.staff, ip));
    const wrong = b.pins.owner === "111111" ? "222222" : "111111";
    for (let i = 0; i < 10; i++) expect((await call("insights", b.slug, wrong, ip, {}, cookie)).status).toBe(401);
    expect((await call("insights", b.slug, b.pins.owner, ip, {}, cookie)).status).toBe(429);
    // Its guesses didn't lock the other devices on that Wi-Fi.
    expect((await call("session", b.slug, b.pins.host, ip)).status).toBe(200);
  });

  it("a forged cookie, or one from another restaurant, doesn't skip the lock", async () => {
    const ip = freshIp();
    const fromA = cookieOf(await call("session", a.slug, a.pins.owner, freshIp()));
    await lockOut(b.slug, ip);
    const forged = `ll_dev_${b.slug}=${Date.now() + 3_600_000}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
    expect((await call("session", b.slug, b.pins.owner, ip, {}, forged)).status).toBe(429);
    expect((await call("session", b.slug, b.pins.owner, ip, {}, fromA.replace(a.slug, b.slug))).status).toBe(429);
    expect((await call("session", b.slug, b.pins.owner, ip, {}, fromA)).status).toBe(429);
  });

  it("the demo never sets the cookie (it never locks anyway)", async () => {
    expect((await call("session", "demo", DEMO_PINS.host)).headers.get("set-cookie")).toBeNull();
  });
});
