// The "table ready" alert on the server: who may be called, what is kept, what leaks (nothing),
// and that a bad push never touches the host's tap. web-push is mocked: no network here.

import { createECDH, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock("web-push", () => ({ sendNotification }));

import { POST as alertRoute } from "@/app/api/r/[slug]/parties/[id]/alert/route";
import { POST as leaveRoute } from "@/app/api/r/[slug]/parties/[id]/leave/route";
import { POST as notifyRoute } from "@/app/api/r/[slug]/parties/[id]/notify/route";
import { GET as statusRoute } from "@/app/api/r/[slug]/parties/[id]/route";
import { GET as queueRoute } from "@/app/api/r/[slug]/queue/route";
import { GET as tablesRoute } from "@/app/api/r/[slug]/tables/route";
import { GET as manifestRoute } from "@/app/r/[slug]/status/[partyId]/manifest.webmanifest/route";
import { checkSubscription, pushPublicKey, sendTableReady } from "./push";
import { getRestaurant } from "./restaurant-store";
import * as store from "./store";

const SLUG = "demo";
const curve = createECDH("prime256v1");
const phoneKey = curve.generateKeys("base64url");
const serverKeys = { publicKey: curve.generateKeys("base64url"), privateKey: curve.getPrivateKey("base64url") };
const SECRET = "secret-device-address";
const subscription = {
  endpoint: `https://fcm.googleapis.com/fcm/send/${SECRET}`,
  keys: { p256dh: phoneKey, auth: randomBytes(16).toString("base64url") },
};

type Handler = (request: Request, ctx: { params: Promise<never> }) => Promise<Response>;
const call = (handler: unknown, id = "", body?: unknown) =>
  (handler as Handler)(
    new Request("http://localhost/api", {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", "x-host-pin": "713206" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug: SLUG, id, partyId: id } as never) },
  );

// The demo opens with every table taken, so clear one.
async function freeTable() {
  const restaurant = (await getRestaurant(SLUG))!;
  await store.updateTable(restaurant, "T11", { kind: "guests-left" });
  await store.updateTable(restaurant, "T11", { kind: "clean" });
  return "T11";
}
const newParty = () => store.createParty(SLUG, "Test", 2, 6);
const turnOn = (id: string, language = "en", sub: unknown = subscription) =>
  call(alertRoute, id, { subscription: sub, language });
const failure = (statusCode?: number) => 
  // The real error carries the address too.
  Object.assign(new Error("push failed"), { statusCode, endpoint: subscription.endpoint });

beforeEach(async () => {
  vi.stubEnv("HOST_PIN", "713206");
  vi.stubEnv("VAPID_PUBLIC_KEY", serverKeys.publicKey);
  vi.stubEnv("VAPID_PRIVATE_KEY", serverKeys.privateKey);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  sendNotification.mockReset().mockResolvedValue({ statusCode: 201 });
  await store.resetRestaurant(SLUG);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("which addresses the server will call", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://jmt17.google.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-by3p.notify.windows.com/w/?token=abc",
  ])("allows %s", (endpoint) => {
    expect(checkSubscription({ ...subscription, endpoint })?.endpoint).toBe(endpoint);
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://example.com/push",
    "https://localhost/push",
    "https://127.0.0.1/push",
    "https://169.254.169.254/latest/meta-data",
    "https://fcm.googleapis.com.example.com/x",
    "https://evilfcm.googleapis.com/x",
    "https://google.com/x",
    "https://eviljmt17.google.com/x",
    "https://jmt17.google.com.example.com/x",
    "https://evilpush.apple.com/x",
    "https://fcm.googleapis.com@example.com/x",
    "https://user:pass@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "file:///etc/passwd",
    "not a url",
    `https://fcm.googleapis.com/${"a".repeat(2100)}`,
    42,
    null,
  ])("refuses %s", (endpoint) => {
    expect(checkSubscription({ ...subscription, endpoint })).toBeNull();
  });

  it("refuses broken keys and drops anything extra", () => {
    for (const keys of [null, {}, { ...subscription.keys, auth: "AAAA" }, { ...subscription.keys, p256dh: "not base64!" }]) {
      expect(checkSubscription({ ...subscription, keys })).toBeNull();
    }
    expect(checkSubscription(null)).toBeNull();
    expect(checkSubscription({ ...subscription, expirationTime: 1, extra: "x" })).toEqual(subscription);
  });
});

describe("turning the alert on", () => {
  it("answers ok only, and no API response ever carries the address", async () => {
    const party = await newParty();
    const saved = await turnOn(party.id);
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ ok: true });
    const answers = [
      await call(statusRoute, party.id),
      await call(queueRoute),
      await call(tablesRoute),
      await call(notifyRoute, party.id, {}),
      await call(statusRoute, party.id),
      await call(queueRoute),
      await call(leaveRoute, party.id, {}),
    ];
    for (const answer of answers) {
      expect(answer.status).toBe(200);
      const text = await answer.text();
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain(subscription.keys.auth);
      expect(text).not.toContain("endpoint");
    }
  });

  it("refuses other addresses, unknown parties and guests who aren't waiting, and keeps nothing", async () => {
    const party = await newParty();
    expect((await turnOn(party.id, "en", { ...subscription, endpoint: "https://example.com/x" })).status).toBe(400);
    expect((await call(alertRoute, party.id, null)).status).toBe(400);
    expect((await turnOn("nobody")).status).toBe(404);
    await store.updatePartyStatus(SLUG, party.id, { status: "notified" });
    expect((await turnOn(party.id)).status).toBe(409);
    expect(await store.takePushTarget(party.id)).toBeNull();
    expect(await store.takePushTarget("nobody")).toBeNull();
  });

  it("is off without keys, or with keys that don't belong together", async () => {
    const party = await newParty();
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect(pushPublicKey()).toBeNull();
    expect((await turnOn(party.id)).status).toBe(503);
    expect((await call(manifestRoute, party.id)).status).toBe(404);
    // Notify works exactly as before.
    expect((await call(notifyRoute, party.id, {})).status).toBe(200);
    expect(sendNotification).not.toHaveBeenCalled();
    vi.stubEnv("VAPID_PRIVATE_KEY", randomBytes(32).toString("base64url"));
    expect(pushPublicKey()).toBeNull();
    vi.stubEnv("VAPID_PRIVATE_KEY", "nonsense!");
    expect(pushPublicKey()).toBeNull();
  });

  it("gives the Home Screen icon this guest's own page", async () => {
    const answer = await call(manifestRoute, "abc");
    expect(answer.headers.get("content-type")).toContain("application/manifest+json");
    expect(await answer.json()).toMatchObject({ start_url: "/r/demo/status/abc?lang=en", display: "standalone" });
  });
});

// The guest switches language in the instant between the host's read and claim. The first read runs at
// once, so changing the saved value right after the call lands exactly in between.
describe("an address saved again while the host is calling", () => {
  const swap = (id: string, change: object) => {
    const { json } = (globalThis as unknown as { __tableTimeMemory: { json: Map<string, string> } }).__tableTimeMemory;
    const key = [...json.keys()].find((k) => k.endsWith(id) && k.includes("push"))!;
    json.set(key, JSON.stringify({ ...JSON.parse(json.get(key)!), ...change }));
  };

  it("uses the new one, once", async () => {
    const party = await newParty();
    await turnOn(party.id, "en");
    const taking = store.takePushTarget(party.id);
    swap(party.id, { language: "es" });
    expect(await taking).toMatchObject({ endpoint: subscription.endpoint, language: "es" });
    expect(await store.takePushTarget(party.id)).toBeNull();
  });

  // The host's call lands right after the guest's new address is saved, before the save checks again.
  it.each([
    ["called", { status: "notified" }, "wrong_status", true],
    ["removed", { status: "left", leftReason: "removed" }, "not_in_line", false],
  ])("keeps a just-saved address only for a guest who was just %s", async (_name, change, answer, kept) => {
    const party = await newParty();
    await turnOn(party.id, "en");
    const memory = (globalThis as unknown as { __tableTimeMemory: { json: Map<string, string>; parties: Map<string, object> } }).__tableTimeMemory;
    const set = memory.json.set.bind(memory.json);
    const spy = vi.spyOn(memory.json, "set").mockImplementation((key, value) => {
      memory.parties.set(party.id, { ...memory.parties.get(party.id), ...change });
      return set(key, value);
    });
    expect(await store.savePushTarget(SLUG, party.id, { ...subscription, language: "es" })).toBe(answer);
    spy.mockRestore();
    const taken = await store.takePushTarget(party.id);
    if (kept) expect(taken).toMatchObject({ language: "es" });
    else expect(taken).toBeNull();
  });

  it("leaves it alone when another request already claimed it", async () => {
    const party = await newParty();
    await turnOn(party.id);
    const taking = store.takePushTarget(party.id);
    swap(party.id, { claimedBy: "someone else" });
    expect(await taking).toBeNull();
  });
});

describe("when the address is deleted", () => {
  it.each([
    ["seated", { status: "seated" }],
    ["left", { status: "left", leftReason: "guest" }],
    ["removed by the host", { status: "left", leftReason: "host_removed" }],
  ] as const)("%s", async (_name, change) => {
    const party = await newParty();
    await turnOn(party.id);
    const result = await store.updatePartyStatus(SLUG, party.id, change as Parameters<typeof store.updatePartyStatus>[2]);
    expect(result.ok).toBe(true);
    expect(await store.takePushTarget(party.id)).toBeNull();
  });

  it("the demo is reset", async () => {
    const party = await newParty();
    await turnOn(party.id);
    await store.resetRestaurant(SLUG);
    expect(await store.takePushTarget(party.id)).toBeNull();
  });
});

describe("sending on notify", () => {
  it("sends once, in the guest's language, with the table, and without the guest's name", async () => {
    const party = await store.createParty(SLUG, "Zelda", 2, 6);
    await turnOn(party.id, "es");
    expect((await call(notifyRoute, party.id, { tableId: await freeTable() })).status).toBe(200);
    await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(1));
    const [to, payload, options] = sendNotification.mock.calls[0];
    expect(to).toEqual(subscription);
    expect(JSON.parse(payload)).toMatchObject({
      title: "¡Tu mesa está lista!",
      body: expect.stringMatching(/Mesa \d+/),
      url: `/r/demo/status/${party.id}?lang=es`,
    });
    expect(payload).not.toContain("Zelda");
    expect(options).toMatchObject({ urgency: "high", timeout: 5000 });
    // A second tap is refused and sends nothing more.
    expect((await call(notifyRoute, party.id, {})).ok).toBe(false);
    expect(await store.takePushTarget(party.id)).toBeNull();
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it("answers the host right away even if the push never finishes", async () => {
    const party = await newParty();
    await turnOn(party.id);
    sendNotification.mockReturnValue(new Promise(() => {}));
    const answer = await call(notifyRoute, party.id, {});
    expect(answer.status).toBe(200);
    expect((await answer.json()).party.status).toBe("notified");
  });

  it("keeps the host's tap working when the push fails", async () => {
    const party = await newParty();
    await turnOn(party.id);
    sendNotification.mockRejectedValue(failure(500));
    expect((await call(notifyRoute, party.id, {})).status).toBe(200);
    await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(2));
    expect((await store.getParty(SLUG, party.id))?.status).toBe("notified");
  });

  it.each([
    [404, "gone", 1],
    [410, "gone", 1],
    [403, "failed", 1],
    [429, "failed", 2],
    [503, "failed", 2],
    [undefined, "failed", 2],
  ] as const)("push service says %s: %s after %s tries, address dropped and never logged", async (status, outcome, tries) => {
    const party = await newParty();
    await turnOn(party.id);
    sendNotification.mockRejectedValue(failure(status));
    const ready = { slug: SLUG, partyId: party.id, restaurantName: "Fern Kitchen", tableNumber: 4 };
    expect(await sendTableReady(ready)).toBe(outcome);
    expect(sendNotification).toHaveBeenCalledTimes(tries);
    expect(await sendTableReady(ready)).toBe("none");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(SECRET);
  });
});

// Upstash puts the whole failed command into its error, and safely() logs errors.
it("never logs the address when Redis refuses to save it", async () => {
  vi.resetModules();
  vi.stubEnv("KV_REST_API_URL", "https://redis.invalid");
  vi.stubEnv("KV_REST_API_TOKEN", "test");
  const party = { id: "abc", restaurantSlug: SLUG, status: "waiting" };
  const seen: string[] = [];
  vi.stubGlobal("fetch", async (url: string | URL, init: { body: string }) => {
    seen.push(init.body);
    if (init.body.includes(SECRET)) return Response.json({ error: "ERR storage limit" }, { status: 400 });
    const answer = { result: JSON.stringify(party) };
    return Response.json(String(url).endsWith("/pipeline") ? JSON.parse(init.body).map(() => answer) : answer);
  });
  try {
    const { POST } = await import("@/app/api/r/[slug]/parties/[id]/alert/route");
    const answer = await call(POST, party.id, { subscription, language: "en" });
    expect(answer.status).toBe(500);
    expect(seen.some((body) => body.includes(SECRET))).toBe(true);
    const logged = vi.mocked(console.error).mock.calls.flat().map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : String(x)));
    expect(logged.length).toBeGreaterThan(0);
    expect(logged.join("\n")).not.toContain(SECRET);
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});
