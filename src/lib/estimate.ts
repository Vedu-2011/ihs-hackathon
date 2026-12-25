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

// The room as it stands: how many tables, when the party now first in line joined, and when everyone
// who was seated came and sat down.
export type RoomPace = {
  tables: number;
  waitingSince: string | null;
  stays?: { joinedAt: string; seatedAt: string }[];
};

// Average minutes between the last 5 seated events in the last 12 hours.
// Needs at least 2 seated events (one interval); otherwise the 6-minute fallback.
// With `room`: time spent waiting since the last seating counts too, once it is longer than usual, and
// the answer is never faster than every table turning over in SHORTEST_MEAL_MINUTES. A long gap is
// left out only if nobody was kept waiting in it.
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
    .map((t, i) => {
      const gap = (t - recent[i]) / 60000;
      return gap <= QUIET_GAP_MINUTES ? gap : keptWaiting(recent[i], t, room?.stays ?? []);
    })
    .filter((gap) => gap !== null);

  const average = (list: number[]) => list.reduce((sum, gap) => sum + gap, 0) / list.length;
  // Nothing to go on yet: start from the guess.
  const known = gaps.length > 0 ? gaps : [FALLBACK_TURN_MINUTES];
  const usual = average(known);
  if (room?.waitingSince) {
    const since = Math.max(recent[recent.length - 1] ?? 0, new Date(room.waitingSince).getTime());
    const stuck = Math.min(QUIET_GAP_MINUTES, (now - since) / 60000);
    if (stuck > usual) return Math.max(floor, average([...known, stuck]));
  }
  return Math.max(floor, usual);
}

// Minutes someone was in line between two seatings (an hour at most), or null if it was really just quiet.
// Only parties that did get a table count: one forgotten on the list says nothing about the pace.
function keptWaiting(from: number, to: number, stays: NonNullable<RoomPace["stays"]>): number | null {
  const joins = stays
    .filter((s) => new Date(s.seatedAt).getTime() >= to)
    .map((s) => new Date(s.joinedAt).getTime())
    .filter((joined) => joined < to);
  if (joins.length === 0) return null;
  const minutes = (to - Math.max(from, Math.min(...joins))) / 60000;
  return minutes >= SHORTEST_MEAL_MINUTES ? Math.min(QUIET_GAP_MINUTES, minutes) : null;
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

// The same wait, but never shorter than `minutes`: no table that fits can be free before then.
export function notBefore(range: WaitRange, minutes: number): WaitRange {
  const low = Math.round(minutes);
  if (range.low >= low) return range;
  const high = Math.max(range.high, Math.round((low / 0.85) * 1.15));
  return { low, high, mid: Math.round((low + high) / 2) };
}

// "5–6 min", or "1 min" when both ends match.
export function formatMinutes({ low, high }: Pick<WaitRange, "low" | "high">): string {
  return low === high ? `${low} min` : `${low}–${high} min`;
}

// "about 5–6 min", "about 1 min" when both ends match, or "a table is free now".
export function formatRange(range: Pick<WaitRange, "low" | "high" | "tableFree">): string {
  if (range.tableFree) return "a table is free now";
  return `about ${formatMinutes(range)}`;
}
