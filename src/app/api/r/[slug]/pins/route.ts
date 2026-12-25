import { trustedDeviceCookie } from "@/lib/access";
import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { readBody } from "@/lib/read-body";
import { hashPin, makePins, pinMatches } from "@/lib/restaurant-pins";
import { getRestaurant, getStoredRestaurant, updateRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG } from "@/lib/restaurants";
import { ACCESS, type Role } from "@/lib/roles";
import { increment, storeKey } from "@/lib/store";

const MAX_NEW_PINS = 10;
const NEW_PIN_WINDOW_SECONDS = 60 * 60;
const ROLES: Role[] = ["staff", "host", "owner"];

// A PIN that got out: the owner swaps it for a new random one. The old one stops working at once, on
// every device. The new one is in this answer only; the store keeps its hash.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/pins">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!(await getRestaurant(slug))) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.owner);
    if (denied) return denied;
    if (slug === DEMO_SLUG) return jsonError("The demo restaurant's PINs can't be changed. Open your own line at /start.", 403);

    const body = (await readBody(request).catch(() => null)) as { role?: unknown } | null;
    const role = ROLES.find((r) => r === body?.role);
    if (!role) return jsonError("Pick which PIN to change.", 400);
    if ((await increment(storeKey("newpins", slug), NEW_PIN_WINDOW_SECONDS)) > MAX_NEW_PINS) {
      return jsonError("That's a lot of new PINs. Please try again in an hour.", 429);
    }

    const stored = await getStoredRestaurant(slug);
    if (!stored) return jsonError(RESTAURANT_NOT_FOUND, 404);
    // Never one of the PINs in use now: two roles with one PIN would give the lower one the higher one's screens.
    const inUse = async (pin: string) => (await Promise.all(ROLES.map((r) => pinMatches(pin, stored.pins[r])))).some(Boolean);
    let pin = makePins()[role];
    while (await inUse(pin)) pin = makePins()[role];
    const hash = await hashPin(pin);

    const result = await updateRestaurant(slug, (current) => ({ ...current, pins: { ...current.pins, [role]: hash } }));
    if (!result.ok) return jsonError("Someone else just saved changes. Please try again.", 409);

    // New PINs sign every device out of its remembered sign-in. This one belongs to the owner: remember it again.
    const response = json({ role, pin });
    const cookie = await trustedDeviceCookie(request, slug, "owner", role === "owner" ? pin : undefined);
    if (cookie) response.headers.append("Set-Cookie", cookie);
    return response;
  });
}
