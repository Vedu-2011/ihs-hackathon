// Calls the real route handlers without a server, for the security checks.
import { expect, vi } from "vitest";
import type { Party } from "@/lib/party";
import type { Role } from "@/lib/roles";

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
export type Spot = { slug: string; pins: Record<Role, string> };
export type Options = { pin?: string; ip?: string; body?: unknown; id?: string; tableId?: string; cookie?: string };

export async function loadRoutes() {
  vi.stubEnv("OWNER_PIN", "359148");
  vi.stubEnv("HOST_PIN", "713206");
  vi.stubEnv("STAFF_PIN", "482915");
  const modules: Record<string, Promise<unknown>> = {
    restaurants: import("@/app/api/restaurants/route"),
    session: import("@/app/api/r/[slug]/session/route"),
    queue: import("@/app/api/r/[slug]/queue/route"),
    tables: import("@/app/api/r/[slug]/tables/route"),
    table: import("@/app/api/r/[slug]/tables/[tableId]/route"),
    settings: import("@/app/api/r/[slug]/settings/route"),
    pins: import("@/app/api/r/[slug]/pins/route"),
    "remove-parties": import("@/app/api/r/[slug]/remove-parties/route"),
    reset: import("@/app/api/r/[slug]/reset/route"),
    wait: import("@/app/api/r/[slug]/wait/route"),
    join: import("@/app/api/r/[slug]/parties/route"),
    "walk-ins": import("@/app/api/r/[slug]/walk-ins/route"),
    party: import("@/app/api/r/[slug]/parties/[id]/route"),
    notify: import("@/app/api/r/[slug]/parties/[id]/notify/route"),
    seat: import("@/app/api/r/[slug]/parties/[id]/seat/route"),
    leave: import("@/app/api/r/[slug]/parties/[id]/leave/route"),
    preorder: import("@/app/api/r/[slug]/parties/[id]/preorder/route"),
    alert: import("@/app/api/r/[slug]/parties/[id]/alert/route"),
    insights: import("@/app/api/r/[slug]/insights/route"),
    layout: import("@/app/api/r/[slug]/layout/route"),
    "sample-join": import("@/app/api/r/[slug]/sample-join/route"),
    "sample-call": import("@/app/api/r/[slug]/parties/[id]/sample-call/route"),
  };
  const handlers: Record<string, Handler> = {};
  for (const [name, module] of Object.entries(modules)) {
    const { GET, POST } = (await module) as { GET?: Handler; POST?: Handler };
    if (GET) handlers[`GET ${name}`] = GET;
    if (POST) handlers[`POST ${name}`] = POST;
  }

  let ips = 0;
  const freshIp = () => `10.9.${Math.floor(++ips / 250)}.${ips % 250}`;

  function call(route: string, slug: string, { pin, ip = freshIp(), body, id = "", tableId = "", cookie }: Options = {}) {
    const method = route.split(" ")[0];
    const request = new Request(`http://localhost/api/r/${slug}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": ip,
        ...(pin ? { "x-host-pin": pin } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    });
    return handlers[route](request, { params: Promise.resolve({ slug, id, tableId }) });
  }

  async function open(tables = [{ seats: 4, count: 10 }], name = "Proof Kitchen"): Promise<Spot> {
    const menu = [{ name: "Lemonade", price: 4, group: "Drinks", description: "" }];
    const response = await call("POST restaurants", "", {
      body: { name, avgCheckPerPerson: 30, timeZone: "America/Los_Angeles", tables, menu },
    });
    expect(response.status).toBe(201);
    return response.json();
  }

  async function join(slug: string, name = "Ana", size = 2, ip?: string): Promise<Party> {
    const response = await call("POST join", slug, { ip, body: { name, size } });
    expect(response.status).toBe(201);
    return (await response.json()).party;
  }

  return { call, open, join, freshIp };
}
