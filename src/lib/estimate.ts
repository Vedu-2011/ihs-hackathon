// Honest wait estimate — ARCHITECTURE.md §7. Pure functions only (no I/O, no clock),
// so the server and the browser compute exactly the same numbers.

export const FALLBACK_TURN_MINUTES = 6;
export const TURN_WINDOW_HOURS = 12;
export const TURN_SAMPLE_SIZE = 5;

export type WaitRange = { low: number; high: number; mid: number };

// Average minutes between the last 5 seated events in the last 12 hours.
// Needs at least 2 seated events (one interval); otherwise the 6-minute fallback.
export function turnIntervalMinutes(seatedAtTimes: string[], now: number): number {
  const windowStart = now - TURN_WINDOW_HOURS * 60 * 60 * 1000;
  const recent = seatedAtTimes
    .map((iso) => new Date(iso).getTime())
    .filter((t) => t >= windowStart && t <= now)
    .sort((a, b) => a - b)
    .slice(-TURN_SAMPLE_SIZE);

  if (recent.length < 2) return FALLBACK_TURN_MINUTES;

  const spanMinutes = (recent[recent.length - 1] - recent[0]) / 60000;
  return spanMinutes / (recent.length - 1);
}

// Big tables free up less often.
export function sizeFactor(size: number): number {
  if (size <= 2) return 0.9;
  if (size <= 4) return 1.0;
  if (size <= 6) return 1.3;
  return 1.6;
}

// position × turnInterval × sizeFactor, shown as −15% … +15%, whole minutes, minimum 1.
export function estimateWait(position: number, size: number, turnInterval: number): WaitRange {
  const estimate = position * turnInterval * sizeFactor(size);
  const low = Math.max(1, Math.round(estimate * 0.85));
  const high = Math.max(low, Math.round(estimate * 1.15));
  return { low, high, mid: Math.round((low + high) / 2) };
}

// "about 5–6 min", or "about 1 min" when both ends match.
export function formatRange(range: Pick<WaitRange, "low" | "high">): string {
  return range.low === range.high
    ? `about ${range.low} min`
    : `about ${range.low}–${range.high} min`;
}
