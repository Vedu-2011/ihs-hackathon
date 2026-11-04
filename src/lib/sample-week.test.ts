import { describe, expect, it } from "vitest";
import { computeInsights } from "./insights";
import { getRestaurant } from "./restaurants";
import { sampleWeek } from "./sample-week";
import { zonedParts, zonedTimeToUtc } from "./zoned-time";

const restaurant = getRestaurant("demo")!;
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
  it("is deterministic: same day → identical parties", () => {
    const morning = Date.parse("2026-11-05T16:00:00Z"); // 8 AM in LA
    const evening = Date.parse("2026-11-06T05:00:00Z"); // 9 PM in LA, same local day
    expect(sampleWeek(restaurant, evening)).toEqual(sampleWeek(restaurant, morning));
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
});
