// SERVER ONLY: "may this request use this restaurant's screen?" Every PIN is checked against
// ONE restaurant: the demo uses its env PINs (pins.ts), every other restaurant only its own
// stored hashes (restaurant-pins.ts). Wrong tries are counted per restaurant and per IP.

import { PIN_HEADER, roleForPin, type AccessCheck } from "./pins";
import { roleForStoredPin } from "./restaurant-pins";
import { getStoredRestaurant } from "./restaurant-store";
import { DEMO_SLUG } from "./restaurants";
import { WRONG_PIN, WRONG_ROLE, type Role } from "./roles";
import { increment, decrement, storeKey } from "./store";

export const MAX_WRONG_PINS = 10;
export const WRONG_PIN_WINDOW_SECONDS = 15 * 60;
export const TOO_MANY_TRIES = "Too many wrong PINs. Please wait 15 minutes and try again.";

// The caller's IP as the host (Vercel) reports it. Unknown callers share one bucket.
export function clientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

const failKey = (slug: string, ip: string) => storeKey("pinfail", slug, ip);

export type RestaurantAccess = AccessCheck | { ok: false; status: 429; error: string };

// 401 wrong PIN · 403 right restaurant, wrong role · 429 too many wrong tries.
export async function checkRestaurantAccess(
  request: Request,
  slug: string,
  allowed: readonly Role[],
): Promise<RestaurantAccess> {
  const pin = request.headers.get(PIN_HEADER)?.trim() ?? "";
  if (!pin) return { ok: false, status: 401, error: WRONG_PIN };

  // The demo's PINs are handed out openly (pitch, Devpost), so guessing them gains nothing, and a room
  // of judges behind one Wi-Fi IP must never lock the live demo. Only real restaurants count.
  if (slug === DEMO_SLUG) return roleCheck(roleForPin(pin), allowed);

  const key = failKey(slug, clientIp(request));
  // Count the try BEFORE the slow PIN check, so many guesses sent at once can't all slip in under
  // the limit. A right PIN gives its count back. Over the limit, the PIN isn't even checked.
  if ((await increment(key, WRONG_PIN_WINDOW_SECONDS)) > MAX_WRONG_PINS) {
    return { ok: false, status: 429, error: TOO_MANY_TRIES };
  }

  const stored = await getStoredRestaurant(slug);
  const role = stored ? await roleForStoredPin(slug, stored.pins, pin) : null;
  if (role) await decrement(key);
  return roleCheck(role, allowed);
}

function roleCheck(role: Role | null, allowed: readonly Role[]): AccessCheck {
  if (!role) return { ok: false, status: 401, error: WRONG_PIN };
  if (!allowed.includes(role)) return { ok: false, status: 403, error: WRONG_ROLE };
  return { ok: true, role };
}
