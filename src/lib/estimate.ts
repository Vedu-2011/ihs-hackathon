// Honest wait estimate — ARCHITECTURE.md §7. Pure functions only (no I/O, no clock),
// so the server and the browser compute exactly the same numbers.

export const FALLBACK_TURN_MINUTES = 6;
export const TURN_WINDOW_HOURS = 12;
export const TURN_SAMPLE_SIZE = 5;

// Nobody's table turns faster than this, however quickly the host seats people. Seating six parties
// into an empty room in a minute says nothing about when the first of them will leave.
export const SHORTEST_MEAL_MINUTES = 30;
// Longer than this with nobody seated is a quiet spell (say, between lunch and dinner), not a slow one.
export const QUIET_GAP_MINUTES = 60;

// tableFree: a table that fits is free right now, so there is no wait to guess.
export type WaitRange = { low: number; high: number; mid: number; tableFree?: true };

// The room as it stands: how many tables, and when the party now first in line joined.
export type RoomPace = { tables: number; waitingSince: string | null };

// Average minutes between the last 5 seated events in the last 12 hours.
// Needs at least 2 seated events (one interval); otherwise the 6-minute fallback.
// With `room`: time spent waiting since the last seating counts too, once it is longer than usual, and
// the answer is never faster than every table turning over in SHORTEST_MEAL_MINUTES.
export function turnIntervalMinutes(seatedAtTimes: string[], now: number, room?: RoomPace): number {
  const floor = room && room.tables > 0 ? SHORTEST_MEAL_MINUTES / room.tables : 0;
  const windowStart = now - TURN_WINDOW_HOURS * 60 * 60 * 1000;
  const recent = seatedAtTimes
    .map((iso) => new Date(iso).getTime())
    .filter((t) => t >= windowStart && t <= now)
    .sort((a, b) => a - b)
    .slice(-TURN_SAMPLE_SIZE);

  const gaps = recent
    .slice(1)
    .map((t, i) => (t - recent[i]) / 60000)
    .filter((gap) => gap <= QUIET_GAP_MINUTES);
  if (gaps.length === 0) return Math.max(floor, FALLBACK_TURN_MINUTES);

  const average = (list: number[]) => list.reduce((sum, gap) => sum + gap, 0) / list.length;
  const usual = average(gaps);
  if (room?.waitingSince) {
    const since = Math.max(recent[recent.length - 1], new Date(room.waitingSince).getTime());
    const stuck = Math.min(QUIET_GAP_MINUTES, (now - since) / 60000);
    if (stuck > usual) return Math.max(floor, average([...gaps, stuck]));
  }
  return Math.max(floor, usual);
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

// "about 5–6 min", "about 1 min" when both ends match, or "a table is free now".
export function formatRange(range: Pick<WaitRange, "low" | "high" | "tableFree">): string {
  if (range.tableFree) return "a table is free now";
  return range.low === range.high
    ? `about ${range.low} min`
    : `about ${range.low}–${range.high} min`;
}
