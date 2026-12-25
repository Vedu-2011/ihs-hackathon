"use client";

// Time zones offered by /start and owner settings.

import { useSyncExternalStore } from "react";

export const ZONES: { id: string; label: string }[] = [
  { id: "America/Los_Angeles", label: "Pacific" },
  { id: "America/Denver", label: "Mountain" },
  { id: "America/Phoenix", label: "Arizona" },
  { id: "America/Chicago", label: "Central" },
  { id: "America/New_York", label: "Eastern" },
  { id: "America/Anchorage", label: "Alaska" },
  { id: "Pacific/Honolulu", label: "Hawaii" },
];

function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ZONES[0].id;
  } catch {
    return ZONES[0].id;
  }
}

const noop = () => () => {};

// This phone's time zone. The page's HTML is made on a server in another zone, so it starts on the
// first one and changes once the page is running (React needs both to match at first).
export function useBrowserZone(): string {
  return useSyncExternalStore(noop, browserZone, () => ZONES[0].id);
}

// The US zones, plus the chosen one if it isn't a US zone.
export function zoneOptions(current: string): { id: string; label: string }[] {
  return ZONES.some((z) => z.id === current) ? ZONES : [{ id: current, label: current.replace(/_/g, " ") }, ...ZONES];
}
