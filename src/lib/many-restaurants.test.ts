// 50 made-up restaurants at once on the real route handlers (see e2e/many-restaurants.ts). web-push is
// mocked, so the test can read exactly what would have gone to whose phone.

import { expect, it, vi } from "vitest";

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock("web-push", () => ({ sendNotification }));

import { createECDH } from "node:crypto";
import { runManyRestaurants, type Send } from "../../e2e/many-restaurants";

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

const ROUTES: Record<string, () => Promise<unknown>> = {
  "": () => import("@/app/api/restaurants/route"),
  queue: () => import("@/app/api/r/[slug]/queue/route"),
  tables: () => import("@/app/api/r/[slug]/tables/route"),
  settings: () => import("@/app/api/r/[slug]/settings/route"),
  insights: () => import("@/app/api/r/[slug]/insights/route"),
  session: () => import("@/app/api/r/[slug]/session/route"),
  wait: () => import("@/app/api/r/[slug]/wait/route"),
  parties: () => import("@/app/api/r/[slug]/parties/route"),
  "parties/id": () => import("@/app/api/r/[slug]/parties/[id]/route"),
  "parties/id/notify": () => import("@/app/api/r/[slug]/parties/[id]/notify/route"),
  "parties/id/seat": () => import("@/app/api/r/[slug]/parties/[id]/seat/route"),
  "parties/id/remove": () => import("@/app/api/r/[slug]/parties/[id]/remove/route"),
  "parties/id/no-show": () => import("@/app/api/r/[slug]/parties/[id]/no-show/route"),
  "parties/id/leave": () => import("@/app/api/r/[slug]/parties/[id]/leave/route"),
  "parties/id/preorder": () => import("@/app/api/r/[slug]/parties/[id]/preorder/route"),
  "parties/id/alert": () => import("@/app/api/r/[slug]/parties/[id]/alert/route"),
};

const send: Send = async ({ method = "GET", path, pin, ip, body }) => {
  const [, , , slug = "", area = "", id = "", action = ""] = path.split("/"); // /api/r/<slug>/<area>/<id>/<action>
  const key = path === "/api/restaurants" ? "" : [area, id && "id", action].filter(Boolean).join("/");
  const handler = ((await ROUTES[key]()) as Record<string, Handler>)[method];
  const response = await handler(
    new Request(`http://localhost${path}`, {
      method,
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip, ...(pin ? { "x-host-pin": pin } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug, id }) },
  );
  return { status: response.status, text: await response.text() };
};

it("50 restaurants and 400 guests at once: nothing crosses over, and each alert goes to the right phone", { timeout: 180_000 }, async () => {
  const keys = createECDH("prime256v1");
  vi.stubEnv("VAPID_PUBLIC_KEY", keys.generateKeys("base64url"));
  vi.stubEnv("VAPID_PRIVATE_KEY", keys.getPrivateKey("base64url"));
  vi.stubEnv("OWNER_PIN", "359148");
  vi.stubEnv("HOST_PIN", "713206");
  vi.stubEnv("STAFF_PIN", "482915");

  // Each PIN check is slow on purpose, so here every PIN is tried at one other restaurant (the HTTP run tries three).
  const { spots, totals } = await runManyRestaurants(send, 50, 8, "unit", [1]);
  await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(50));
  expect(totals).toMatchObject({ restaurants: 50, guests: 400, wrongPinTries: 300, crossGuestTries: 19_600, crossActionTries: 450 });

  // One alert per restaurant, to its first guest's phone, naming that restaurant and that guest's page.
  for (const spot of spots) {
    const first = spot.guests[0];
    const sent = sendNotification.mock.calls.filter(([target]) => target.endpoint.endsWith(`/${spot.mark}-${first.id}`));
    expect(sent).toHaveLength(1);
    const payload = JSON.parse(sent[0][1]);
    expect(payload.url).toBe(`/r/${spot.slug}/status/${first.id}?lang=en`);
    expect(payload.body).toContain(spot.name);
  }
});
