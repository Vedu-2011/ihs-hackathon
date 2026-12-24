import { describe, expect, it } from "vitest";
import { computeInsights } from "./insights";
import { DEMO_RESTAURANT } from "./restaurants";
import { sampleWeek } from "./sample-week";
import { zonedParts, zonedTimeToUtc } from "./zoned-time";

const restaurant = DEMO_RESTAURANT;
const TZ = restaurant.timeZone;
const insightsAt = (now: number) =>
  computeInsights(sampleWeek(restaurant, now), {
    now,
    avgCheckPerPerson: restaurant.avgCheckPerPerson,
    menu: restaurant.menu,
    timeZone: TZ,
  });

// A few different "todays", including the judging day and a Sunday after the DST change.
const NOWS = ["2026-11-03T19:00:00Z", "2026-11-05T19:00:00Z", "2026-11-08T22:00:00Z", "2026-11-12T03:00:00Z"].map(
  (s) => new Date(s).getTime(),
);

describe("sampleWeek", () => {
  it("is deterministic: same moment → identical parties", () => {
    const morning = Date.parse("2026-11-05T16:00:00Z"); // 8 AM in LA
    expect(sampleWeek(restaurant, morning)).toEqual(sampleWeek(restaurant, morning));
  });

  // Frozen to the anchor week the live site showed on Nov 4: the pitch headline never moves.
  it.each([...NOWS, Date.parse("2026-11-04T18:30:00Z"), Date.parse("2027-02-14T20:00:00Z")])(
    "always gives the pitch headline: 20 walkaways ≈ $2,240 (now = %s)",
    (now) => {
      const insights = insightsAt(now);
      expect(insights.walkaways).toBe(20);
      expect(insights.lostRevenue).toBe(2240);
      expect(insights.parties).toBe(243);
    },
  );

  it("shows the same charts on any day (same weekday pattern, same waits)", () => {
    const base = insightsAt(NOWS[0]);
    for (const now of NOWS.slice(1)) {
      const other = insightsAt(now);
      expect(other.busyGrid).toEqual(base.busyGrid);
      expect(other.waitByHour).toEqual(base.waitByHour);
      expect(other.preorderRevenue).toBe(base.preorderRevenue);
      expect(other.estimateAccuracy).toBe(base.estimateAccuracy);
    }
  });

  it("covers the 7 full local days before today and nothing from today", () => {
    for (const now of NOWS) {
      const today = zonedParts(now, TZ);
      const todayStart = zonedTimeToUtc(today.year, today.month, today.day, 0, 0, TZ);
      const weekStart = zonedTimeToUtc(today.year, today.month, today.day - 7, 0, 0, TZ);
      const joined = sampleWeek(restaurant, now).map((p) => Date.parse(p.joinedAt));
      expect(Math.min(...joined)).toBeGreaterThanOrEqual(weekStart);
      expect(Math.max(...joined)).toBeLessThan(todayStart);
    }
  });

  it.each(NOWS)("gives a believable week (now = %s)", (now) => {
    const insights = insightsAt(now);
    expect(insights.walkaways).toBeGreaterThanOrEqual(15);
    expect(insights.walkaways).toBeLessThanOrEqual(30);
    // Guests (seats) who walked away; × avgCheckPerPerson gives the headline dollars.
    const lostSeats = insights.lostRevenue / restaurant.avgCheckPerPerson;
    expect(lostSeats).toBeGreaterThanOrEqual(40);
    expect(lostSeats).toBeLessThanOrEqual(105);
    expect(insights.walkawayRate).toBeGreaterThan(0.06);
    expect(insights.walkawayRate).toBeLessThan(0.14);
    expect(insights.estimateAccuracy).toBeGreaterThan(0.8);
  });

  it("is busiest on Friday/Saturday evenings", () => {
    for (const now of NOWS) {
      const grid = insightsAt(now).busyGrid;
      const max = Math.max(...grid.flat());
      const busiestDays = grid.flatMap((row, day) => row.flatMap((count, hour) => (count === max ? [[day, hour]] : [])));
      for (const [day, hour] of busiestDays) {
        expect([4, 5]).toContain(day); // Fri, Sat
        expect(hour).toBeGreaterThanOrEqual(17);
      }
    }
  });

  it("pre-orders on about a third of seated parties, using real menu items", () => {
    const parties = sampleWeek(restaurant, NOWS[0]);
    const seated = parties.filter((p) => p.status === "seated");
    const share = seated.filter((p) => p.preorder.length > 0).length / seated.length;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.45);
    const menuIds = new Set(restaurant.menu.map((m) => m.id));
    expect(parties.every((p) => p.preorder.every((i) => menuIds.has(i.itemId)))).toBe(true);
  });
});

describe("zonedTimeToUtc", () => {
  it("handles the PDT → PST change (Nov 1 2026)", () => {
    expect(new Date(zonedTimeToUtc(2026, 10, 31, 19, 0, TZ)).toISOString()).toBe("2026-11-01T02:00:00.000Z"); // PDT
    expect(new Date(zonedTimeToUtc(2026, 11, 2, 19, 0, TZ)).toISOString()).toBe("2026-11-03T03:00:00.000Z"); // PST
    expect(new Date(zonedTimeToUtc(2026, 11, 0, 12, 0, TZ)).toISOString()).toBe("2026-10-31T19:00:00.000Z"); // day 0 = Oct 31
  });

  // Some places spring forward at midnight, so that day starts at 1:00.
  it.each([
    ["America/Havana", 2027, 3, 14, "2027-03-14T05:00:00.000Z"],
    ["America/Santiago", 2027, 9, 5, "2027-09-05T04:00:00.000Z"],
    ["Africa/Cairo", 2027, 4, 30, "2027-04-29T22:00:00.000Z"],
  ])("midnight that %s skips is the first minute of the day, not an hour before it", (zone, year, month, day, want) => {
    const start = zonedTimeToUtc(year, month, day, 0, 0, zone);
    expect(new Date(start).toISOString()).toBe(want);
    expect(zonedParts(start, zone)).toMatchObject({ day, hour: 1, minute: 0 });
    expect(zonedParts(start - 60_000, zone)).toMatchObject({ hour: 23, minute: 59 });
  });

  it("a time the US clocks skip moves an hour later (2:30 AM on Mar 14 2027 is 3:30 AM)", () => {
    expect(new Date(zonedTimeToUtc(2027, 3, 14, 2, 30, TZ)).toISOString()).toBe("2027-03-14T10:30:00.000Z");
  });
});
