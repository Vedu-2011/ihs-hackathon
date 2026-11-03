"use client";

// Keeps the host PIN in sessionStorage (cleared when the tab closes) and lets React
// subscribe to it with useSyncExternalStore. Storage can throw, so every access is wrapped.

const key = (slug: string) => `tabletime:${slug}:hostPin`;
const listeners = new Set<() => void>();

export function subscribeHostPin(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Fallback when sessionStorage is blocked or full: the PIN lasts until the page reloads.
// Always kept in sync, so reads work even if only the write to storage failed.
const memoryPins = new Map<string, string>();

export function readHostPin(slug: string): string | null {
  let stored: string | null = null;
  try {
    stored = window.sessionStorage.getItem(key(slug));
  } catch {
    // Storage unavailable — use the memory copy below.
  }
  return stored ?? memoryPins.get(slug) ?? null;
}

export function saveHostPin(slug: string, pin: string | null) {
  if (pin === null) memoryPins.delete(slug);
  else memoryPins.set(slug, pin);
  try {
    if (pin === null) window.sessionStorage.removeItem(key(slug));
    else window.sessionStorage.setItem(key(slug), pin);
  } catch {
    // The memory copy above still works for this page.
  }
  listeners.forEach((l) => l());
}
