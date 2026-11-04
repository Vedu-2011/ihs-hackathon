// SERVER ONLY: maps a PIN to a role. The browser sends the PIN in the `x-host-pin` header;
// each role's PIN lives in an env var (HOST_PIN, STAFF_PIN, OWNER_PIN). PINs are not secrets
// here (see CLAUDE.md), but the SERVER decides what each role may do (roles.ts says what).

import { timingSafeEqual } from "node:crypto";
import { WRONG_PIN, WRONG_ROLE, type Role } from "./roles";

export const PIN_HEADER = "x-host-pin";

const ENV_NAME: Record<Role, string> = { staff: "STAFF_PIN", host: "HOST_PIN", owner: "OWNER_PIN" };
const DEV_FALLBACK_HOST_PIN = "1234";
// Checked highest role first, so if two env vars ever hold the same PIN it gets the bigger role.
const ROLES_BY_RANK: Role[] = ["owner", "host", "staff"];

let warned = false;

// The PIN for each role that has one. Local dev without HOST_PIN gets "1234" as the host PIN.
function configuredPins(): Partial<Record<Role, string>> {
  const pins: Partial<Record<Role, string>> = {};
  for (const role of ROLES_BY_RANK) {
    const pin = process.env[ENV_NAME[role]]?.trim();
    if (pin) pins[role] = pin;
  }
  if (!pins.host && process.env.NODE_ENV !== "production") {
    if (!warned) {
      console.warn(`[LineLess] HOST_PIN is not set. Using "${DEV_FALLBACK_HOST_PIN}" for local development only.`);
      warned = true;
    }
    pins.host = DEV_FALLBACK_HOST_PIN;
  }
  return pins;
}

function samePin(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// The role this PIN signs in as, or null if it matches none.
export function roleForPin(pin: string): Role | null {
  const pins = configuredPins();
  return ROLES_BY_RANK.find((role) => pins[role] !== undefined && samePin(pin, pins[role]!)) ?? null;
}

export type AccessCheck = { ok: true; role: Role } | { ok: false; status: 401 | 403 | 500; error: string };

// 401 = unknown PIN, 403 = a real PIN whose role isn't allowed here, 500 = no PINs set up.
export function checkAccess(request: Request, allowed: readonly Role[]): AccessCheck {
  if (Object.keys(configuredPins()).length === 0) {
    return { ok: false, status: 500, error: "PINs not configured. Add HOST_PIN in the Vercel settings." };
  }
  const role = roleForPin(request.headers.get(PIN_HEADER) ?? "");
  if (!role) return { ok: false, status: 401, error: WRONG_PIN };
  if (!allowed.includes(role)) return { ok: false, status: 403, error: WRONG_ROLE };
  return { ok: true, role };
}
