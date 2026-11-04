// Owner Insights: pure metrics over a list of parties (sample week and/or live).
// No I/O — callers pass parties, the menu, the time zone and "now".

import { isWalkaway } from "./line";
import type { Party } from "./party";
import { servedPreorderRevenue } from "./preorder";
import type { MenuItem } from "./restaurants";
import { hourLabel, WEEKDAY_NAMES, zonedParts, zonedTimeToUtc } from "./zoned-time";

// A seated party counts as "accurately quoted" if the real wait was within this of the quote.
export const ACCURACY_TOLERANCE_MINUTES = 5;
export const INSIGHT_DAYS = 7;

const ms = (iso: string) => new Date(iso).getTime();
const waitMinutes = (p: Party) => (ms(p.seatedAt!) - ms(p.joinedAt)) / 60000;
const seatedOnly = (parties: Party[]) => parties.filter((p) => p.status === "seated" && p.seatedAt);

export function lostRevenue(parties: Party[], avgCheckPerPerson: number): number {
  return parties.filter(isWalkaway).reduce((sum, p) => sum + p.size * avgCheckPerPerson, 0);
}

// Rate = walkaways ÷ parties that finished (seated or walked away). Parties the host
// removed (mistakes, duplicates) and parties still in line aren't counted either way.
export function walkawayStats(parties: Party[]): { count: number; rate: number | null } {
  const count = parties.filter(isWalkaway).length;
  const finished = count + seatedOnly(parties).length;
  return { count, rate: finished === 0 ? null : count / finished };
}

// Average joined → seated minutes, rounded; null if nobody was seated.
export function averageWait(parties: Party[]): number | null {
  const seated = seatedOnly(parties);
  if (seated.length === 0) return null;
  return Math.round(seated.reduce((sum, p) => sum + waitMinutes(p), 0) / seated.length);
}

export type HourWait = { hour: number; label: string; avgWait: number | null; seated: number };

// Average wait for parties seated, grouped by the local hour they joined. Always 24 entries.
export function waitByHour(parties: Party[], timeZone: string): HourWait[] {
  const totals = Array.from({ length: 24 }, () => ({ sum: 0, n: 0 }));
  for (const p of seatedOnly(parties)) {
    const { hour } = zonedParts(ms(p.joinedAt), timeZone);
    totals[hour].sum += waitMinutes(p);
    totals[hour].n += 1;
  }
  return totals.map((t, hour) => ({
    hour,
    label: hourLabel(hour),
    avgWait: t.n === 0 ? null : Math.round(t.sum / t.n),
    seated: t.n,
  }));
}

// Parties that joined, by local weekday (row 0 = Monday) × hour (column 0–23).
export function partiesByDayHour(parties: Party[], timeZone: string): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const p of parties) {
    const { weekday, hour } = zonedParts(ms(p.joinedAt), timeZone);
    grid[weekday][hour] += 1;
  }
  return grid;
}

// Share of seated parties whose real wait was within ±5 min of what we quoted.
// Parties without a quote (created before estimates existed) are skipped.
export function estimateAccuracy(parties: Party[]): { rate: number | null; checked: number } {
  const quoted = seatedOnly(parties).filter((p) => p.quotedMinutes !== null);
  if (quoted.length === 0) return { rate: null, checked: 0 };
  const close = quoted.filter((p) => Math.abs(waitMinutes(p) - p.quotedMinutes!) <= ACCURACY_TOLERANCE_MINUTES);
  return { rate: close.length / quoted.length, checked: quoted.length };
}

// Plain-English takeaway for the wait-by-hour chart.
export function describeWaitPeak(hours: HourWait[]): string {
  const withData = hours.filter((h) => h.avgWait !== null);
  if (withData.length === 0) return "No seated parties yet, so there's no wait pattern to show.";
  const peak = withData.reduce((a, b) => (b.avgWait! > a.avgWait! ? b : a));
  return `Waits peak around ${peak.label} at about ${peak.avgWait} min. That's when guests are most likely to walk away, so staff up and push pre-orders before then.`;
}

// Plain-English takeaway for the busiest-times heatmap.
export function describeBusiest(grid: number[][]): string {
  let best = { day: 0, hour: 0, count: 0 };
  grid.forEach((row, day) =>
    row.forEach((count, hour) => {
      if (count > best.count) best = { day, hour, count };
    }),
  );
  if (best.count === 0) return "No parties yet, so there are no busy times to show.";
  const parties = best.count === 1 ? "1 party" : `${best.count} parties`;
  return `Busiest slot: ${WEEKDAY_NAMES[best.day]} at ${hourLabel(best.hour)} (${parties}). Schedule your strongest host and prep the kitchen for that rush.`;
}

export type Insights = {
  days: number;
  parties: number;
  walkaways: number;
  walkawayRate: number | null;
  lostRevenue: number;
  avgWaitMinutes: number | null;
  preorderRevenue: number;
  estimateAccuracy: number | null;
  accuracyChecked: number;
  waitByHour: HourWait[];
  busyGrid: number[][];
  waitTakeaway: string;
  busyTakeaway: string;
};

// Start of the window: local midnight INSIGHT_DAYS days ago (matches the sample week).
export function insightsWindowStart(now: number, timeZone: string): number {
  const today = zonedParts(now, timeZone);
  return zonedTimeToUtc(today.year, today.month, today.day - INSIGHT_DAYS, 0, 0, timeZone);
}

export function computeInsights(
  allParties: Party[],
  options: { now: number; avgCheckPerPerson: number; menu: MenuItem[]; timeZone: string },
): Insights {
  const { now, avgCheckPerPerson, menu, timeZone } = options;
  const start = insightsWindowStart(now, timeZone);
  const parties = allParties.filter((p) => ms(p.joinedAt) >= start && ms(p.joinedAt) <= now);

  const walkaways = walkawayStats(parties);
  const accuracy = estimateAccuracy(parties);
  const hours = waitByHour(parties, timeZone);
  const grid = partiesByDayHour(parties, timeZone);

  return {
    days: INSIGHT_DAYS,
    parties: parties.length,
    walkaways: walkaways.count,
    walkawayRate: walkaways.rate,
    lostRevenue: lostRevenue(parties, avgCheckPerPerson),
    avgWaitMinutes: averageWait(parties),
    preorderRevenue: servedPreorderRevenue(parties, menu),
    estimateAccuracy: accuracy.rate,
    accuracyChecked: accuracy.checked,
    waitByHour: hours,
    busyGrid: grid,
    waitTakeaway: describeWaitPeak(hours),
    busyTakeaway: describeBusiest(grid),
  };
}
