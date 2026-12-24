// Attacks and odd moments, on the real route handlers: PIN guessing, floods, strange names and ids,
// two hosts on one table, a table the owner removed. Each fixed problem keeps its test here.

import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Party } from "./party";
import type { Role } from "./roles";
import type { TableView } from "./tables";

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Spot = { slug: string; pins: Record<Role, string> };
type Options = { pin?: string; ip?: string; body?: unknown; id?: string; tableId?: string; cookie?: string };

const h: Record<string, Handler> = {};
let ips = 0;
const freshIp = () => `10.8.${Math.floor(++ips / 250)}.${ips % 250}`;

beforeAll(async () => {
  vi.stubEnv("OWNER_PIN", "359148");
  vi.stubEnv("HOST_PIN", "713206");
  vi.stubEnv("STAFF_PIN", "482915");
  const modules: [string, Promise<unknown>][] = [
    ["restaurants", import("@/app/api/restaurants/route")],
    ["session", import("@/app/api/r/[slug]/session/route")],
    ["queue", import("@/app/api/r/[slug]/queue/route")],
    ["tables", import("@/app/api/r/[slug]/tables/route")],
    ["settings", import("@/app/api/r/[slug]/settings/route")],
    ["insights", import("@/app/api/r/[slug]/insights/route")],
    ["wait", import("@/app/api/r/[slug]/wait/route")],
    ["walk-ins", import("@/app/api/r/[slug]/walk-ins/route")],
    ["join", import("@/app/api/r/[slug]/parties/route")],
    ["party", import("@/app/api/r/[slug]/parties/[id]/route")],
    ["notify", import("@/app/api/r/[slug]/parties/[id]/notify/route")],
    ["seat", import("@/app/api/r/[slug]/parties/[id]/seat/route")],
    ["leave", import("@/app/api/r/[slug]/parties/[id]/leave/route")],
    ["remove", import("@/app/api/r/[slug]/parties/[id]/remove/route")],
    ["preorder", import("@/app/api/r/[slug]/parties/[id]/preorder/route")],
  ];
  for (const [name, module] of modules) {
    const { GET, POST } = (await module) as { GET?: Handler; POST?: Handler };
    if (GET) h[`GET ${name}`] = GET;
    if (POST) h[`POST ${name}`] = POST;
  }
});

function call(route: string, slug: string, { pin, ip = freshIp(), body, id = "", tableId = "", cookie }: Options = {}) {
  const [method] = route.split(" ");
  return h[route](
    new Request(`http://localhost/api/r/${encodeURIComponent(slug)}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": ip,
        ...(pin ? { "x-host-pin": pin } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body ?? {}),
    }),
    { params: Promise.resolve({ slug, id, tableId }) },
  );
}

const form = { name: "Break Test Kitchen", avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables: [{ seats: 4, count: 3 }], menu: [] as unknown[] };

async function open(over: Partial<typeof form> = {}): Promise<Spot> {
  const response = await call("POST restaurants", "", { body: { ...form, ...over } });
  expect(response.status).toBe(201);
  return response.json();
}
async function join(slug: string, name = "Ana", size = 2): Promise<Party> {
  const response = await call("POST join", slug, { body: { name, size } });
  expect(response.status).toBe(201);
  return (await response.json()).party;
}
const tablesOf = async (spot: Spot): Promise<TableView[]> => (await (await call("GET tables", spot.slug, { pin: spot.pins.host })).json()).tables; // host: the staff answer has no party ids
async function savedTables(slug: string) {
  const [{ getTableStates }, { getRestaurant }] = await Promise.all([import("./store"), import("./restaurant-store")]);
  return { readTables: Object.keys(await getTableStates((await getRestaurant(slug))!)) };
}
const wrongFor = (spot: Spot) => ["111111", "222222", "333333", "444444"].find((pin) => !Object.values(spot.pins).includes(pin))!;
const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";

describe("PIN guessing", () => {
  it("signing in again doesn't buy a staff device more guesses at the owner PIN", async () => {
    const spot = await open();
    const ip = freshIp();
    const wrong = wrongFor(spot);
    let checked = 0;
    for (let round = 0; round < 5; round++) {
      // Even while locked, the PIN this device already used must keep working (checked below).
      const cookie = cookieOf(await call("GET session", spot.slug, { pin: spot.pins.staff, ip }));
      for (let i = 0; i < 10; i++) {
        if ((await call("GET insights", spot.slug, { pin: wrong, ip, cookie })).status !== 429) checked++;
      }
      await new Promise((resolve) => setTimeout(resolve, 2)); // a later sign-in gets a later cookie
    }
    expect(checked).toBeLessThanOrEqual(10);
    // Locked out of guessing, but its own PIN still works, and so does the owner on another phone.
    const cookie = cookieOf(await call("GET session", spot.slug, { pin: spot.pins.staff, ip }));
    expect((await call("GET tables", spot.slug, { pin: spot.pins.staff, ip, cookie })).status).toBe(200);
    expect((await call("GET insights", spot.slug, { pin: spot.pins.owner, ip, cookie })).status).toBe(429);
    expect((await call("GET insights", spot.slug, { pin: spot.pins.owner, ip })).status).toBe(200);
    // A cookie edited to say "owner" is worth nothing.
    const edited = cookie.replace(".staff.", ".owner.");
    expect((await call("GET insights", spot.slug, { pin: spot.pins.staff, ip, cookie: edited })).status).toBe(403);
  });

  it("an owner cookie left on a shared tablet can't be used to find the owner PIN", async () => {
    const spot = await open();
    const ip = freshIp();
    const cookie = cookieOf(await call("GET session", spot.slug, { pin: spot.pins.owner, ip }));
    const wrong = wrongFor(spot);
    for (let i = 0; i < 12; i++) await call("GET insights", spot.slug, { pin: wrong, ip, cookie });
    // The right PIN has to look exactly like a wrong one by now.
    expect((await call("GET insights", spot.slug, { pin: spot.pins.owner, ip, cookie })).status).toBe(429);
    // Other devices still work.
    expect((await call("GET insights", spot.slug, { pin: spot.pins.owner, ip })).status).toBe(200);
  });

  it("a host tablet where the owner signs in properly doesn't use up its tries", async () => {
    const spot = await open();
    const ip = freshIp();
    const cookie = cookieOf(await call("GET session", spot.slug, { pin: spot.pins.host, ip }));
    for (let i = 0; i < 12; i++) expect((await call("GET insights", spot.slug, { pin: spot.pins.owner, ip, cookie })).status).toBe(200);
    expect((await call("GET queue", spot.slug, { pin: spot.pins.host, ip, cookie })).status).toBe(200);
  });

  it("a signed-in device sending 30 requests at once is never told 'too many wrong PINs'", async () => {
    const spot = await open();
    const ip = freshIp();
    const cookie = cookieOf(await call("GET session", spot.slug, { pin: spot.pins.host, ip }));
    const answers = await Promise.all(Array.from({ length: 30 }, () => call("GET queue", spot.slug, { pin: spot.pins.host, ip, cookie })));
    expect(answers.map((r) => r.status)).toEqual(Array(30).fill(200));
  });
});

describe("a flood of joins", () => {
  it("one phone in a loop is stopped, and other guests can still join", async () => {
    const spot = await open();
    const ip = freshIp();
    const answers = await Promise.all(Array.from({ length: 200 }, () => call("POST join", spot.slug, { ip, body: { name: "Loop", size: 2 } })));
    const joined = answers.filter((r) => r.status === 201).length;
    expect(joined).toBeGreaterThanOrEqual(40); // a full waiting room on one Wi-Fi
    expect(joined).toBeLessThan(100);
    expect(answers.filter((r) => r.status === 429)).toHaveLength(200 - joined);
    expect((await call("POST join", spot.slug, { body: { name: "Next guest", size: 2 } })).status).toBe(201);
  });
});

describe("odd names", () => {
  it("hidden tag characters can't make two names look the same, and flag emoji survive", async () => {
    const spot = await open();
    expect((await join(spot.slug, "Ana\u{e0041}\u034f\u180e")).name).toBe("Ana");
    const wales = "\u{1f3f4}\u{e0067}\u{e0062}\u{e0077}\u{e006c}\u{e0073}\u{e007f} Lee";
    expect((await join(spot.slug, wales)).name).toBe(wales);
  });

  const INVISIBLE = ["\u200b\u200b", "\u2060", "\ufeff", "\u202e\u202d", "\u0000\u0007", "\u00ad", "\u3164", "\u200d"];
  it.each(INVISIBLE)("an invisible name (%j) is refused for guests, walk-ins and restaurants", async (name) => {
    const spot = await open();
    expect((await call("POST join", spot.slug, { body: { name, size: 2 } })).status).toBe(400);
    expect((await call("POST walk-ins", spot.slug, { pin: spot.pins.host, body: { name, size: 2 } })).status).toBe(400);
    expect((await call("POST restaurants", "", { body: { ...form, name } })).status).toBe(400);
  });

  it("text-direction tricks, line breaks and control characters are taken out", async () => {
    const spot = await open({ name: "Red\u202eLantern\u0007 Cafe" });
    expect((await (await call("GET settings", spot.slug, { pin: spot.pins.owner })).json()).name).toBe("RedLantern Cafe");
    expect((await join(spot.slug, "Ana\u202e\nLee\u0000")).name).toBe("Ana Lee");
  });

  it("real names in any writing system are kept as typed", async () => {
    const spot = await open();
    for (const name of ["José Núñez", "李小龍", "עמית", "अनिता", "O'Brien & Sons", "👨‍👩‍👧 Lee", "علی‌رضا", "<script>alert(1)</script>"]) {
      expect((await join(spot.slug, name)).name).toBe(name);
    }
  });

  it("a name of 30 emoji or 30 accented letters is taken whole, by phone and at the stand", async () => {
    const spot = await open();
    for (const name of ["🎉".repeat(30), "e\u0301".repeat(30)]) {
      expect((await join(spot.slug, name)).name).toBe(name);
      const walkIn = await call("POST walk-ins", spot.slug, { pin: spot.pins.host, body: { name, size: 2 } });
      expect(walkIn.status).toBe(201);
      expect((await walkIn.json()).party.name).toBe(name);
    }
  });

  it("a very long name, or something that isn't text, gets a friendly 400", async () => {
    const spot = await open();
    for (const name of ["x".repeat(31), "🎉".repeat(31), "e" + "\u0301".repeat(60), "x".repeat(1_000_000), 42, null, { toString: "x" }, ["Ana"], undefined]) {
      expect((await call("POST join", spot.slug, { body: { name, size: 2 } })).status).toBe(400);
    }
    for (const size of [0, 9, -1, 2.5, "2", null, Number.MAX_SAFE_INTEGER]) {
      expect((await call("POST join", spot.slug, { body: { name: "Ana", size } })).status).toBe(400);
    }
    for (const body of ["null", "[]", '"hi"', "{broken", "", "5"]) {
      expect((await call("POST join", spot.slug, { body })).status).toBe(400);
    }
  });
});

describe("huge and hostile menus", () => {
  it("too many or too long items are refused, and script tags stay plain text", async () => {
    const item = { name: "Soda", price: 4, group: "Drinks" };
    const tries: unknown[] = [Array(21).fill(item), Array(50_000).fill(item), [{ ...item, name: "x".repeat(500_000) }], [{ ...item, price: 1e99 }], "menu", [null], [[item]]];
    for (const menu of tries) expect((await call("POST restaurants", "", { body: { ...form, menu } })).status).toBe(400);
    for (const tables of [Array(50_000).fill({ seats: 4, count: 1 }), [{ seats: 4, count: 1e9 }], [{ seats: 5, count: 1 }], [], {}]) {
      expect((await call("POST restaurants", "", { body: { ...form, tables } })).status).toBe(400);
    }
    const spot = await open({ menu: [{ ...item, name: "<img src=x onerror=alert(1)>" }, { ...item, name: "__proto__" }, { ...item, name: "constructor" }] });
    const { menu } = await (await call("GET settings", spot.slug, { pin: spot.pins.owner })).json();
    expect(menu.map((m: { name: string }) => m.name)).toEqual(["<img src=x onerror=alert(1)>", "__proto__", "constructor"]);
    const guest = await join(spot.slug);
    const order = await call("POST preorder", spot.slug, { id: guest.id, body: { items: menu.map((m: { id: string }) => ({ itemId: m.id, qty: 10 })) } });
    expect((await order.json()).order.total).toBe(120);
  });
});

describe("odd ids", () => {
  const IDS = ["", " ", "..", "../../queue", "%00", "\u0000", "null", "undefined", "__proto__", "constructor", "x".repeat(5000), "a:b", "demo", "*", "💥", "' OR 1=1"];
  it("an odd party id is a friendly 404 everywhere, and holds no table", async () => {
    const spot = await open();
    for (const id of IDS) {
      expect((await call("GET party", spot.slug, { id })).status).toBe(404);
      expect((await call("POST leave", spot.slug, { id })).status).toBe(404);
      for (const action of ["notify", "seat", "remove"]) {
        const response = await call(`POST ${action}`, spot.slug, { id, pin: spot.pins.host, body: { tableId: "T1" } });
        expect([action, id, response.status]).toEqual([action, id, 404]);
      }
    }
    expect((await tablesOf(spot))[0]).toMatchObject({ status: "available", reservedFor: null });
  });

  it("a flood of notifies for made-up parties never blocks the real one", async () => {
    const spot = await open();
    const guest = await join(spot.slug);
    const notify = (id: string) => call("POST notify", spot.slug, { id, pin: spot.pins.host, body: { tableId: "T1" } });
    const ghosts = Array.from({ length: 5 }, (_, i) => notify(`ghost${i}`));
    const [real, ...rest] = await Promise.all([notify(guest.id), ...ghosts]);
    expect(real.status).toBe(200);
    expect(rest.map((r) => r.status)).toEqual(Array(5).fill(404));
  });

  it("an odd restaurant or table id is a 404 too", async () => {
    for (const slug of [...IDS.filter((id) => id !== "demo" && id !== "null" && id !== "undefined"), "DEMO", "demo ", "a--b", "-a"]) {
      expect((await call("GET party", slug, { id: "x" })).status).toBe(404);
    }
    const spot = await open();
    const guest = await join(spot.slug);
    for (const tableId of ["T99", "__proto__", "constructor", " T1", "x".repeat(5000)]) {
      expect((await call("POST notify", spot.slug, { id: guest.id, pin: spot.pins.host, body: { tableId } })).status).toBe(404);
      expect((await call("POST seat", spot.slug, { id: guest.id, pin: spot.pins.host, body: { tableId } })).status).toBe(404);
    }
  });
});

describe("two hosts, double taps", () => {
  it("two hosts promise or fill one table: exactly one party gets it", async () => {
    for (const action of ["notify", "seat"]) {
      const spot = await open();
      const guests = await Promise.all(["Ana", "Ben", "Cy", "Dee"].map((name) => join(spot.slug, name)));
      const answers = await Promise.all(guests.map((g) => call(`POST ${action}`, spot.slug, { id: g.id, pin: spot.pins.host, body: { tableId: "T1" } })));
      expect(answers.filter((r) => r.status === 200)).toHaveLength(1);
      const { parties } = await (await call("GET queue", spot.slug, { pin: spot.pins.host })).json();
      const table = (await tablesOf(spot))[0];
      if (action === "seat") {
        expect(parties).toHaveLength(3);
        expect(guests.map((g) => g.id)).toContain(table.partyId);
      } else {
        const told = parties.filter((p: Party) => p.status === "notified");
        expect(told).toHaveLength(1);
        expect(table.reservedFor?.partyId).toBe(told[0].id);
      }
    }
  });

  it("a double tap on notify, seat or leave counts once", async () => {
    const spot = await open();
    const [a, b] = [await join(spot.slug, "Ana"), await join(spot.slug, "Ben")];
    const twice = (route: string, id: string, body?: unknown) =>
      Promise.all([1, 2].map(() => call(route, spot.slug, { id, pin: spot.pins.host, body }))).then((r) => r.map((x) => x.status).sort());
    expect(await twice("POST notify", a.id, { tableId: "T1" })).toEqual([200, 409]);
    expect((await tablesOf(spot))[0].reservedFor?.partyId).toBe(a.id);
    expect(await twice("POST seat", a.id, { tableId: "T1" })).toEqual([200, 200]); // the second host sees it worked; saved once
    expect((await tablesOf(spot))[0]).toMatchObject({ status: "occupied", partyId: a.id });
    expect(await twice("POST leave", b.id)).toEqual([200, 409]);
    const { insights } = await (await call("GET insights", spot.slug, { pin: spot.pins.owner })).json();
    expect(insights).toMatchObject({ parties: 2 });
  });
});

describe("a table the owner removes", () => {
  const save = (spot: Spot, count: number) => call("POST settings", spot.slug, { pin: spot.pins.owner, body: { ...form, tables: [{ seats: 4, count }] } });

  it("a table held for a party that left can be removed again", async () => {
    const spot = await open({ tables: [{ seats: 4, count: 1 }, { seats: 2, count: 1 }] });
    const guest = await join(spot.slug, "Ana", 4);
    const table = (await tablesOf(spot)).find((t) => t.seats === 4)!;
    expect((await call("POST notify", spot.slug, { id: guest.id, pin: spot.pins.host, body: { tableId: table.id } })).status).toBe(200);
    const noFour = { ...form, tables: [{ seats: 2, count: 1 }] };
    expect((await call("POST settings", spot.slug, { pin: spot.pins.owner, body: noFour })).status).toBe(409); // held: stays
    expect((await call("POST leave", spot.slug, { id: guest.id })).status).toBe(200);
    expect((await (await call("GET settings", spot.slug, { pin: spot.pins.owner })).json()).minimums[4]).toBe(0);
    expect((await call("POST settings", spot.slug, { pin: spot.pins.owner, body: noFour })).status).toBe(200);
    expect(await tablesOf(spot)).toHaveLength(1);
    // Nothing is left behind for the removed table.
    const { readTables } = await savedTables(spot.slug);
    expect(readTables).not.toContain(table.id);
  });

  it("a table a held party sat down at while the owner was saving still counts as taken", async () => {
    const { busyTableIds } = await import("./tables");
    const spot = await open();
    const guest = await join(spot.slug);
    const now = new Date().toISOString();
    // The floor was read just before they sat down, the party just after.
    const before = { T1: { status: "available" as const, partyId: null, since: now, heldFor: guest.id, heldAt: now } };
    const seated: Party = { ...guest, status: "seated", tableId: "T1", seatedAt: now };
    expect([...busyTableIds(before, [seated], now)]).toEqual(["T1"]);
    expect([...busyTableIds(before, [{ ...seated, tableId: "T2" }], now)]).toEqual([]);
  });

  it("a party told a table that vanished in the same moment can still be seated", async () => {
    const spot = await open();
    const { updateRestaurant } = await import("./restaurant-store");
    const told = async (name: string) => {
      const guest = await join(spot.slug, name);
      expect((await call("POST notify", spot.slug, { id: guest.id, pin: spot.pins.host, body: { tableId: "T3" } })).status).toBe(200);
      return guest;
    };
    const ana = await told("Ana");
    // The save that slipped in between: T3 is gone, Ana was already told to come.
    await updateRestaurant(spot.slug, (r) => ({ ...r, tables: r.tables.filter((t) => t.id !== "T3") }));
    expect((await (await call("GET party", spot.slug, { id: ana.id })).json()).table).toBeNull();
    const seated = await call("POST seat", spot.slug, { id: ana.id, pin: spot.pins.host, body: { tableId: "T1" } });
    expect(seated.status).toBe(200);
    expect((await tablesOf(spot))[0]).toMatchObject({ status: "occupied", partyId: ana.id });
  });

  it("the owner saving fewer tables while a host promises one never loses the party", async () => {
    for (let round = 0; round < 5; round++) {
      const spot = await open();
      const guest = await join(spot.slug);
      await Promise.all([
        call("POST notify", spot.slug, { id: guest.id, pin: spot.pins.host, body: { tableId: "T3" } }),
        save(spot, 1),
      ]);
      const seated = await call("POST seat", spot.slug, { id: guest.id, pin: spot.pins.host });
      expect(seated.status).toBe(200);
    }
  });
});

describe("what an answer gives away inside one restaurant", () => {
  it("a guest's answers never name another guest, and no answer carries a PIN hash", async () => {
    const spot = await open();
    const [ana] = [await join(spot.slug, "Anaq"), await join(spot.slug, "Benq")];
    const text = async (response: Response) => (await response.text()) + (response.headers.get("set-cookie") ?? "");
    const guest = [
      await text(await call("GET party", spot.slug, { id: ana.id })),
      await text(await call("POST preorder", spot.slug, { id: ana.id, body: { items: [] } })),
      await text(await call("GET wait", spot.slug)),
      await text(await call("POST join", spot.slug, { body: { name: "Cyq", size: 2 } })),
      await text(await call("POST leave", spot.slug, { id: ana.id })),
    ];
    for (const answer of guest) expect(answer).not.toContain("Benq");
    const staff = await Promise.all(["session", "queue", "tables", "insights", "settings"].map(async (r) => text(await call(`GET ${r}`, spot.slug, { pin: spot.pins.owner }))));
    for (const answer of [...guest, ...staff]) {
      expect(answer).not.toMatch(/scrypt|endpoint|p256dh/);
      for (const pin of Object.values(spot.pins)) expect(answer).not.toMatch(new RegExp(`(?<!\\d)${pin}(?!\\d)`));
    }
    // Without a PIN, the staff screens' data says nothing at all.
    for (const route of ["queue", "tables", "insights", "settings"]) {
      const response = await call(`GET ${route}`, spot.slug);
      expect(response.status).toBe(401);
      expect(Object.keys(await response.json())).toEqual(["error"]);
    }
  });
});
