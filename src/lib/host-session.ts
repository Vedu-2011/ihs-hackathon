"use client";

// Keeps the host PIN in sessionStorage (cleared when the tab closes) and lets React
// subscribe to it with useSyncExternalStore. Storage can throw, so every access is wrapped.

const key = (slug: string) => `tabletime:${slug}:hostPin`;
const listeners = new Set<() => void>();

export function subscribeHostPin(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readHostPin(slug: string): string | null {
  try {
    return window.sessionStorage.getItem(key(slug));
  } catch {
    return memoryPins.get(slug) ?? null;
  }
}

// Fallback when sessionStorage is blocked: the PIN lasts until the page reloads.
const memoryPins = new Map<string, string>();

export function saveHostPin(slug: string, pin: string | null) {
  try {
    if (pin === null) window.sessionStorage.removeItem(key(slug));
    else window.sessionStorage.setItem(key(slug), pin);
  } catch {
    if (pin === null) memoryPins.delete(slug);
    else memoryPins.set(slug, pin);
  }
  listeners.forEach((l) => l());
}
