// Time zones offered by /start and owner settings.

export const ZONES: { id: string; label: string }[] = [
  { id: "America/Los_Angeles", label: "Pacific" },
  { id: "America/Denver", label: "Mountain" },
  { id: "America/Phoenix", label: "Arizona" },
  { id: "America/Chicago", label: "Central" },
  { id: "America/New_York", label: "Eastern" },
  { id: "America/Anchorage", label: "Alaska" },
  { id: "Pacific/Honolulu", label: "Hawaii" },
];

export function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ZONES[0].id;
  } catch {
    return ZONES[0].id;
  }
}

// The US zones, plus the chosen one if it isn't a US zone.
export function zoneOptions(current: string): { id: string; label: string }[] {
  return ZONES.some((z) => z.id === current) ? ZONES : [{ id: current, label: current.replace(/_/g, " ") }, ...ZONES];
}
