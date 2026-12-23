// SERVER ONLY: "may this request use this restaurant's screen?" Every PIN is checked against
// ONE restaurant: the demo uses its env PINs (pins.ts), every other restaurant only its own
// stored hashes (restaurant-pins.ts). Wrong tries are counted per restaurant and per IP.

import { createHmac, timingSafeEqual } from "node:crypto";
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

// ---- Trusted devices ----
// A restaurant's tablets usually share one Wi-Fi IP with its guests, so a guest typing wrong PINs
// could lock the host stand mid-service. A device that has already used a right PIN gets a signed
// cookie and counts wrong tries on its own counter instead of the shared IP one. The cookie is
// signed with the restaurant's own PIN hashes (server-only), so it can't be forged and stops
// working as soon as the PINs change. Lasts one long shift.
export const DEVICE_COOKIE_HOURS = 16;
const deviceCookieName = (slug: string) => `ll_dev_${slug}`;
const deviceMac = (slug: string, hashes: Record<Role, string>, expires: number) =>
  createHmac("sha256", `${hashes.staff}|${hashes.host}|${hashes.owner}`).update(`device|${slug}|${expires}`).digest("base64url");

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

// The device's signature if its cookie is real and current, else null.
function trustedDevice(request: Request, slug: string, hashes: Record<Role, string>): string | null {
  const [expiresText, mac] = (readCookie(request, deviceCookieName(slug)) ?? "").split(".");
  const expires = Number(expiresText);
  if (!mac || !Number.isFinite(expires) || expires < Date.now()) return null;
  const want = Buffer.from(deviceMac(slug, hashes, expires));
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got) ? mac : null;
}

// Set-Cookie value for a device that just used a right PIN (not for the demo, which never locks).
export async function trustedDeviceCookie(request: Request, slug: string): Promise<string | null> {
  if (slug === DEMO_SLUG) return null;
  const stored = await getStoredRestaurant(slug);
  if (!stored) return null;
  const expires = Date.now() + DEVICE_COOKIE_HOURS * 3600 * 1000;
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${deviceCookieName(slug)}=${expires}.${deviceMac(slug, stored.pins, expires)}; Path=/api/r/${slug}; Max-Age=${DEVICE_COOKIE_HOURS * 3600}; HttpOnly; SameSite=Strict${secure}`;
}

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

  const stored = await getStoredRestaurant(slug);
  if (!stored) return { ok: false, status: 401, error: WRONG_PIN };

  // A trusted device counts its wrong tries on its own counter (so a staff tablet can't guess the
  // owner PIN without limit either); everyone else counts per IP.
  const device = trustedDevice(request, slug, stored.pins);
  const key = device ? storeKey("pinfail-dev", slug, device) : failKey(slug, clientIp(request));
  // Count the try BEFORE the slow PIN check, so many guesses sent at once can't all slip in under
  // the limit. A right PIN gives its count back. Over the limit, the PIN isn't even checked.
  if ((await increment(key, WRONG_PIN_WINDOW_SECONDS)) > MAX_WRONG_PINS) {
    return { ok: false, status: 429, error: TOO_MANY_TRIES };
  }
  const role = await roleForStoredPin(slug, stored.pins, pin);
  if (role) await decrement(key);
  return roleCheck(role, allowed);
}

function roleCheck(role: Role | null, allowed: readonly Role[]): AccessCheck {
  if (!role) return { ok: false, status: 401, error: WRONG_PIN };
  if (!allowed.includes(role)) return { ok: false, status: 403, error: WRONG_ROLE };
  return { ok: true, role };
}
