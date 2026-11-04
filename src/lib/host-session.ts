"use client";

// Keeps the signed-in PIN and its role in sessionStorage (cleared when the tab closes) and
// lets React subscribe with useSyncExternalStore. The role only decides what the UI shows;
// the server checks the PIN's role on every request. Storage can throw, so every access is wrapped.

import type { Role } from "./roles";

const key = (slug: string) => `tabletime:${slug}:hostPin`;
const roleKey = (slug: string) => `tabletime:${slug}:hostRole`;
const ROLES: Role[] = ["staff", "host", "owner"];
const listeners = new Set<() => void>();

export function subscribeHostPin(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Fallback when sessionStorage is blocked or full: the PIN lasts until the page reloads.
// Always kept in sync, so reads work even if only the write to storage failed.
const memoryPins = new Map<string, string>();
const memoryRoles = new Map<string, Role>();

export function readHostPin(slug: string): string | null {
  let stored: string | null = null;
  try {
    stored = window.sessionStorage.getItem(key(slug));
  } catch {
    // Storage unavailable — use the memory copy below.
  }
  return stored ?? memoryPins.get(slug) ?? null;
}

// The role the stored PIN signed in as; null if unknown (e.g. a PIN saved before roles existed).
export function readHostRole(slug: string): Role | null {
  let stored: string | null = null;
  try {
    stored = window.sessionStorage.getItem(roleKey(slug));
  } catch {
    // Storage unavailable — use the memory copy below.
  }
  const role = stored ?? memoryRoles.get(slug) ?? null;
  return ROLES.includes(role as Role) ? (role as Role) : null;
}

// Signs in (pin + role) or out (null).
export function saveHostPin(slug: string, pin: string | null, role: Role | null = null) {
  if (pin === null) {
    memoryPins.delete(slug);
    memoryRoles.delete(slug);
  } else {
    memoryPins.set(slug, pin);
    if (role) memoryRoles.set(slug, role);
  }
  try {
    if (pin === null) {
      window.sessionStorage.removeItem(key(slug));
      window.sessionStorage.removeItem(roleKey(slug));
    } else {
      window.sessionStorage.setItem(key(slug), pin);
      if (role) window.sessionStorage.setItem(roleKey(slug), role);
    }
  } catch {
    // The memory copy above still works for this page.
  }
  listeners.forEach((l) => l());
}
