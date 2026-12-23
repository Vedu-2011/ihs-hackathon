// SERVER ONLY: "may this request use this restaurant's screen?" Every PIN is checked against
// ONE restaurant: the demo uses its env PINs (pins.ts), every other restaurant only its own
// stored hashes (restaurant-pins.ts). Wrong tries are counted per restaurant and per IP.

import { createHmac, timingSafeEqual } from "node:crypto";
import { PIN_HEADER, roleForPin, type AccessCheck } from "./pins";
import { roleForStoredPin } from "./restaurant-pins";
import { getStoredRestaurant } from "./restaurant-store";
import { DEMO_SLUG } from "./restaurants";
import { WRONG_PIN, WRONG_ROLE, type Role } from "./roles";
import { increment, decrement, readCount, storeKey } from "./store";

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
// could lock the host stand mid-service. A device that used a right PIN gets a signed cookie that
// says which role it signed in as and which PIN it used (as a signature, never the PIN itself):
// - that same PIN again is let straight in, so a lockout or a burst of polling can't stop it
//   (until 10 wrong PINs came with this very cookie: otherwise a cookie the owner left on a shared
//   tablet would keep saying yes to the right PIN, and give it away);
// - any other PIN is a guess, counted per role and IP. Not per cookie: signing in again would hand
//   out a new cookie with new guesses, and a staff tablet could work its way to the owner PIN.
// Signed with the restaurant's own PIN hashes (server-only), so it can't be forged and stops
// working as soon as the PINs change. Lasts one long shift.
export const DEVICE_COOKIE_HOURS = 16;
const deviceCookieName = (slug: string) => `ll_dev_${slug}`;
const sign = (hashes: Record<Role, string>, ...parts: string[]) =>
  createHmac("sha256", `${hashes.staff}|${hashes.host}|${hashes.owner}`).update(parts.join("|")).digest("base64url");
const deviceMac = (slug: string, hashes: Record<Role, string>, expires: number, role: string) =>
  sign(hashes, "device", slug, String(expires), role);
const pinMac = (slug: string, hashes: Record<Role, string>, expires: number, role: string, pin: string) =>
  sign(hashes, "device-pin", slug, String(expires), role, pin);

function sameText(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

// The role this device signed in as, and whether `pin` is the PIN it did that with. null = the
// cookie is missing, forged, expired, or from before the PINs changed.
function trustedDevice(
  request: Request,
  slug: string,
  hashes: Record<Role, string>,
  pin: string,
): { role: Role; samePin: boolean; mac: string } | null {
  const [expiresText, role, mac, usedPin] = (readCookie(request, deviceCookieName(slug)) ?? "").split(".");
  const expires = Number(expiresText);
  if (!role || !mac || !usedPin || !Number.isFinite(expires) || expires < Date.now()) return null;
  if (!sameText(mac, deviceMac(slug, hashes, expires, role))) return null;
  return { role: role as Role, mac, samePin: sameText(usedPin, pinMac(slug, hashes, expires, role, pin)) };
}

// Set-Cookie value for a device that just used a right PIN (not for the demo, which never locks).
export async function trustedDeviceCookie(request: Request, slug: string, role: Role): Promise<string | null> {
  if (slug === DEMO_SLUG) return null;
  const stored = await getStoredRestaurant(slug);
  if (!stored) return null;
  const expires = Date.now() + DEVICE_COOKIE_HOURS * 3600 * 1000;
  const pin = request.headers.get(PIN_HEADER)?.trim() ?? "";
  const value = [expires, role, deviceMac(slug, stored.pins, expires, role), pinMac(slug, stored.pins, expires, role, pin)].join(".");
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${deviceCookieName(slug)}=${value}; Path=/api/r/${slug}; Max-Age=${DEVICE_COOKIE_HOURS * 3600}; HttpOnly; SameSite=Strict${secure}`;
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

  const device = trustedDevice(request, slug, stored.pins, pin);
  const cookieKey = device && storeKey("pinfail-cookie", slug, device.mac);
  if (device?.samePin && cookieKey && (await readCount(cookieKey)) < MAX_WRONG_PINS) return roleCheck(device.role, allowed);
  const ip = clientIp(request);
  const key = device ? storeKey("pinfail-dev", slug, device.role, ip) : failKey(slug, ip);
  // Count the try BEFORE the slow PIN check, so many guesses sent at once can't all slip in under
  // the limit. A right PIN gives its count back. Over the limit, the PIN isn't even checked.
  const counts = await Promise.all((cookieKey ? [key, cookieKey] : [key]).map((k) => increment(k, WRONG_PIN_WINDOW_SECONDS)));
  if (counts.some((n) => n > MAX_WRONG_PINS)) {
    return { ok: false, status: 429, error: TOO_MANY_TRIES };
  }
  const role = await roleForStoredPin(slug, stored.pins, pin);
  if (role) await Promise.all((cookieKey ? [key, cookieKey] : [key]).map(decrement));
  return roleCheck(role, allowed);
}

function roleCheck(role: Role | null, allowed: readonly Role[]): AccessCheck {
  if (!role) return { ok: false, status: 401, error: WRONG_PIN };
  if (!allowed.includes(role)) return { ok: false, status: 403, error: WRONG_ROLE };
  return { ok: true, role };
}

// ---- Joining the line ----
// Anyone can join without a PIN, so one phone in a loop could fill the line with made-up parties.
// The limit is per restaurant and IP, and high enough for a full waiting room on one Wi-Fi.
// The demo gets more: a whole room of judges may share one Wi-Fi.
export const MAX_JOINS = 60;
export const MAX_DEMO_JOINS = 300;
export const JOIN_WINDOW_SECONDS = 15 * 60;
export const TOO_MANY_JOINS = "A lot of parties just joined from this Wi-Fi. Please ask the host to add you.";

export async function mayJoin(request: Request, slug: string): Promise<boolean> {
  const joins = await increment(storeKey("joins", slug, clientIp(request)), JOIN_WINDOW_SECONDS);
  return joins <= (slug === DEMO_SLUG ? MAX_DEMO_JOINS : MAX_JOINS);
}
