// SERVER ONLY: PINs for restaurants made at /start. Three different random 8-digit PINs,
// stored only as salted scrypt hashes ("scrypt$<salt hex>$<hash hex>"). The demo's PINs stay
// the env vars (pins.ts).

import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Role } from "./roles";

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

const KEY_LENGTH = 32;
const SALT_BYTES = 16;
export const PIN_LENGTH = 8;
const PIN_SHAPE = /^\d{6}(\d{2})?$/; // restaurants opened before this keep their 6-digit PINs
const ROLES: Role[] = ["staff", "host", "owner"];

const randomPin = () => String(randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, "0");

// One PIN per role, all three different.
export function makePins(): Record<Role, string> {
  const used = new Set<string>();
  const pins = {} as Record<Role, string>;
  for (const role of ROLES) {
    let pin = randomPin();
    while (used.has(pin)) pin = randomPin();
    used.add(pin);
    pins[role] = pin;
  }
  return pins;
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await scryptAsync(pin, salt, KEY_LENGTH);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function hashPins(pins: Record<Role, string>): Promise<Record<Role, string>> {
  const [staff, host, owner] = await Promise.all(ROLES.map((role) => hashPin(pins[role])));
  return { staff, host, owner };
}

export async function pinMatches(pin: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(pin, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// scrypt is slow on purpose, and the host screen asks every 2 seconds, so a PIN that already
// matched is remembered for a few minutes (per server instance). The key includes the stored
// hashes, so it can never answer for a different restaurant or after the PINs change.
const CACHE_MS = 5 * 60_000;
const CACHE_MAX = 500;
const matched = new Map<string, { role: Role; at: number }>();

// The role this PIN opens at this restaurant, or null. Checks only this restaurant's hashes.
export async function roleForStoredPin(slug: string, hashes: Record<Role, string>, pin: string): Promise<Role | null> {
  if (!PIN_SHAPE.test(pin)) return null;
  const cacheKey = `${slug}|${pin}|${hashes.staff}|${hashes.host}|${hashes.owner}`;
  const hit = matched.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.role;

  const results = await Promise.all(ROLES.map((role) => pinMatches(pin, hashes[role])));
  // Highest role first, like the demo's env PINs.
  const role = (["owner", "host", "staff"] as Role[]).find((r) => results[ROLES.indexOf(r)]) ?? null;
  if (role) {
    if (matched.size >= CACHE_MAX) matched.clear();
    matched.set(cacheKey, { role, at: Date.now() });
  }
  return role;
}
