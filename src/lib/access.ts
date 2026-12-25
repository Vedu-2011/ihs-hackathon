// SERVER ONLY: "may this request use this restaurant's screen?" Every PIN is checked against
// ONE restaurant: the demo uses its env PINs (pins.ts), every other restaurant only its own
// stored hashes (restaurant-pins.ts). Wrong tries are counted per restaurant and per IP.

import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP, isIPv6 } from "node:net";
import { PIN_HEADER, roleForPin, type AccessCheck } from "./pins";
import { roleForStoredPin } from "./restaurant-pins";
import { getStoredRestaurant } from "./restaurant-store";
import { DEMO_SLUG } from "./restaurants";
import { WRONG_PIN, WRONG_ROLE, type Role } from "./roles";
import { clearCount, increment, decrement, readCount, storeKey } from "./store";

export const MAX_WRONG_PINS = 10;
export const WRONG_PIN_WINDOW_SECONDS = 15 * 60;
export const TOO_MANY_TRIES =
  "Too many wrong PINs. Please wait 15 minutes, or sign in once on mobile data: after that, this device can use its PIN on any Wi-Fi.";

// Guesses are also added up for the whole restaurant, or many addresses together would get many times the
// guesses. Restaurants opened before Dec 24, 2026 can still have 6-digit PINs, which need a far lower
// total than 8 digits do. They are counted apart, so 6-digit guesses never use up an 8-digit restaurant's
// total. Signed-in devices (below) keep working when a total is used up.
export const PIN_TOTAL_WINDOW_SECONDS = 60 * 60;
export const MAX_WRONG_SHORT_PINS = 60;
export const MAX_WRONG_LONG_PINS = 1000;
const isShortPin = (pin: string) => /^\d{6}$/.test(pin);
const totalKey = (slug: string, pin: string) => storeKey("pinfail-all", slug, isShortPin(pin) ? "short" : "long");

// The caller's IP as the host (Vercel) reports it: Vercel overwrites both headers, so a visitor can't make
// one up there. Unknown callers share one bucket.
export function clientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  const ip = real || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return ip ? sameVisitor(ip) : "unknown";
}

// One home or phone gets a whole block of IPv6 addresses (a /64) and can switch between them freely, so
// the block counts as one visitor. IPv4 written the IPv6 way is that IPv4.
function sameVisitor(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!isIPv6(ip)) return isIP(ip) ? ip : "unknown";
  const [head, tail] = ip.toLowerCase().split("%")[0].split("::");
  const parts = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const all = tail === undefined ? parts : [...parts, ...Array(Math.max(0, 8 - parts.length - end.length)).fill("0"), ...end];
  return `${all.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":")}::/64`;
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
// working as soon as the PINs change. It gives nothing without the PIN, so it can last: a tablet left
// at the stand overnight is still known the next evening.
export const DEVICE_COOKIE_HOURS = 30 * 24;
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
// `hashes` are the ones that PIN was checked against, never read again here: if the owner changes the PIN
// between the check and this line, the cookie must be as dead as the PIN.
// `pin` is only passed when the owner has just been given a new one.
export function trustedDeviceCookie(
  request: Request,
  slug: string,
  role: Role,
  hashes: Record<Role, string> | null,
  pin = request.headers.get(PIN_HEADER)?.trim() ?? "",
): string | null {
  if (!hashes) return null;
  const expires = Date.now() + DEVICE_COOKIE_HOURS * 3600 * 1000;
  const value = [expires, role, deviceMac(slug, hashes, expires, role), pinMac(slug, hashes, expires, role, pin)].join(".");
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${deviceCookieName(slug)}=${value}; Path=/api/r/${slug}; Max-Age=${DEVICE_COOKIE_HOURS * 3600}; HttpOnly; SameSite=Strict${secure}`;
}

// `hashes`: the PIN hashes the PIN was checked against (null for the demo). Never sent to a browser.
export type RestaurantAccess =
  | { ok: true; role: Role; hashes: Record<Role, string> | null }
  | Exclude<AccessCheck, { ok: true }>
  | { ok: false; status: 429; error: string };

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
  if (slug === DEMO_SLUG) return roleCheck(roleForPin(pin), allowed, null);

  const stored = await getStoredRestaurant(slug);
  if (!stored) return { ok: false, status: 401, error: WRONG_PIN };

  const device = trustedDevice(request, slug, stored.pins, pin);
  const cookieKey = device && storeKey("pinfail-cookie", slug, device.mac);
  if (device?.samePin && cookieKey && (await readCount(cookieKey)) < MAX_WRONG_PINS) return roleCheck(device.role, allowed, stored.pins);
  const ip = clientIp(request);
  const key = device ? storeKey("pinfail-dev", slug, device.role, ip) : failKey(slug, ip);
  // Count the try BEFORE the slow PIN check, so many guesses sent at once can't all slip in under
  // the limit. A right PIN gives its count back. Over the limit, the PIN isn't even checked.
  const counts = await Promise.all((cookieKey ? [key, cookieKey] : [key]).map((k) => increment(k, WRONG_PIN_WINDOW_SECONDS)));
  if (counts.some((n) => n > MAX_WRONG_PINS)) {
    return { ok: false, status: 429, error: TOO_MANY_TRIES };
  }
  // Only guesses this address was still allowed count towards the restaurant's total.
  const total = totalKey(slug, pin);
  if ((await increment(total, PIN_TOTAL_WINDOW_SECONDS)) > (isShortPin(pin) ? MAX_WRONG_SHORT_PINS : MAX_WRONG_LONG_PINS)) {
    return { ok: false, status: 429, error: TOO_MANY_TRIES };
  }
  const role = await roleForStoredPin(slug, stored.pins, pin);
  if (role) await Promise.all([key, total, ...(cookieKey ? [cookieKey] : [])].map(decrement));
  return roleCheck(role, allowed, stored.pins);
}

function roleCheck(role: Role | null, allowed: readonly Role[], hashes: Record<Role, string> | null): RestaurantAccess {
  if (!role) return { ok: false, status: 401, error: WRONG_PIN };
  if (!allowed.includes(role)) return { ok: false, status: 403, error: WRONG_ROLE };
  return { ok: true, role, hashes };
}

// ---- Joining the line ----
// Anyone can join without a PIN, so one phone in a loop could fill the line with made-up parties.
// The limit is per restaurant and IP, and high enough for a full waiting room on one Wi-Fi.
// The demo gets more: a whole room of judges may share one Wi-Fi.
export const MAX_JOINS = 60;
export const MAX_DEMO_JOINS = 300;
export const JOIN_WINDOW_SECONDS = 15 * 60;
export const TOO_MANY_JOINS = "A lot of parties just joined from this Wi-Fi. Please ask the host to add you.";

// A short burst limit for the whole restaurant, for somebody using many addresses. No real door sees this
// many parties in five minutes, and one address alone can't reach it. It ends by itself, or as soon as the
// host removes the made-up parties. From half of it on, an address that already sent several parties has
// to wait, so a few busy addresses can't use up the room of a guest on their own phone.
export const MAX_JOIN_BURST = 150;
export const MAX_DEMO_JOIN_BURST = 600;
export const FEW_JOINS = 5;
export const JOIN_BURST_SECONDS = 5 * 60;
export const LINE_BUSY = "A lot of parties are joining at once. Please try again in a few minutes, or ask the host to add you.";
const burstKey = (slug: string) => storeKey("joinburst", slug);

// Counts this try. The message for a guest who can't join right now, or null.
export async function joinProblem(request: Request, slug: string): Promise<string | null> {
  const [perAddress, burst] = slug === DEMO_SLUG ? [MAX_DEMO_JOINS, MAX_DEMO_JOIN_BURST] : [MAX_JOINS, MAX_JOIN_BURST];
  const myKey = storeKey("joins", slug, clientIp(request));
  const mine = await increment(myKey, JOIN_WINDOW_SECONDS);
  if (mine > perAddress) return TOO_MANY_JOINS;
  const everyone = await increment(burstKey(slug), JOIN_BURST_SECONDS);
  if (everyone <= (mine > FEW_JOINS ? burst / 2 : burst)) return null;
  // A try the whole-restaurant burst turned away takes nobody's place: give back both the
  // restaurant's count and this address's own, so a guest's retries never use up their 60.
  await Promise.all([decrement(burstKey(slug)), decrement(myKey)]);
  return LINE_BUSY;
}

export const endJoinBurst = (slug: string) => clearCount(burstKey(slug));
