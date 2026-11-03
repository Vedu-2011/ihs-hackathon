// Host PIN check for the host-only API routes. The browser sends the PIN in the
// `x-host-pin` header; the real value lives only in the HOST_PIN env var.

import { timingSafeEqual } from "node:crypto";

export const HOST_PIN_HEADER = "x-host-pin";
const DEV_FALLBACK_PIN = "1234";

let warned = false;

// null = not configured in production (host routes must refuse).
function configuredPin(): string | null {
  const pin = process.env.HOST_PIN?.trim();
  if (pin) return pin;
  if (process.env.NODE_ENV === "production") return null;
  if (!warned) {
    console.warn(`[TableTime] HOST_PIN is not set. Using "${DEV_FALLBACK_PIN}" for local development only.`);
    warned = true;
  }
  return DEV_FALLBACK_PIN;
}

function samePin(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export type PinCheck = { ok: true } | { ok: false; status: 401 | 500; error: string };

export function checkHostPin(request: Request): PinCheck {
  const expected = configuredPin();
  if (expected === null) {
    return { ok: false, status: 500, error: "Host PIN not configured. Add HOST_PIN in the Vercel settings." };
  }
  const given = request.headers.get(HOST_PIN_HEADER) ?? "";
  if (!samePin(given, expected)) {
    return { ok: false, status: 401, error: "That PIN didn't work. Please try again." };
  }
  return { ok: true };
}
