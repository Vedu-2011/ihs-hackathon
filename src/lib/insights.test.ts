import { describe, expect, it } from "vitest";
import {
  averageWait,
  computeInsights,
  describeBusiest,
  describeWaitPeak,
  estimateAccuracy,
  lostRevenue,
  partiesByDayHour,
  waitByHour,
  walkawayStats,
} from "./insights";
import type { Party } from "./party";
import { servedPreorderRevenue } from "./preorder";
import type { MenuItem } from "./restaurants";

const TZ = "America/Los_Angeles";
const MENU: MenuItem[] = [{ id: "lemonade", name: "Lemonade", description: "", price: 4.5, group: "Drinks", prepMinutes: 3 }];
// Saturday Nov 7 2026, 7:00 PM in Los Angeles (PST, UTC−8) = 03:00 UTC Sunday.
const SAT_7PM = Date.UTC(2026, 10, 8, 3, 0);
const at = (base: number, minutes: number) => new Date(base + minutes * 60000).toISOString();

function party(id: string, overrides: Partial<Party> = {}): Party {
  return {
    id,
    restaurantSlug: "demo",
    name: id,
    size: 2,
    status: "seated",
    leftReason: null,
    joinedAt: at(SAT_7PM, 0),
    notifiedAt: null,
    seatedAt: at(SAT_7PM, 20),
    leftAt: null,
    quotedMinutes: 20,
    preorder: [],
    ...overrides,
  };
}

const walkedAway = (id: string, size: number, leftReason: "self" | "no_show" = "self") =>
  party(id, { size, status: "left", leftReason, seatedAt: null, leftAt: at(SAT_7PM, 15) });

describe("lostRevenue", () => {
  it("is walkaway size × average check, ignoring parties the host removed", () => {
    const parties = [
      walkedAway("a", 4),
      walkedAway("b", 2, "no_show"),
      party("removed", { size: 6, status: "left", leftReason: "removed", seatedAt: null }),
      party("seated", { size: 8 }),
    ];
    expect(lostRevenue(parties, 24)).toBe(144);
  });
});

describe("walkawayStats", () => {
  it("counts walkaways and divides by parties that finished", () => {
    const parties = [walkedAway("a", 2), party("s1"), party("s2"), party("s3"), party("waiting", { status: "waiting", seatedAt: null })];
    expect(walkawayStats(parties)).toEqual({ count: 1, rate: 0.25 });
  });

  it("has no rate when nobody finished", () => {
    expect(walkawayStats([])).toEqual({ count: 0, rate: null });
  });
});

describe("averageWait", () => {
  it("averages joined → seated minutes for seated parties only", () => {
    const parties = [party("a", { seatedAt: at(SAT_7PM, 10) }), party("b", { seatedAt: at(SAT_7PM, 21) }), walkedAway("c", 2)];
    expect(averageWait(parties)).toBe(16);
    expect(averageWait([walkedAway("c", 2)])).toBeNull();
  });
});

describe("waitByHour", () => {
  it("groups seated waits by the restaurant's local join hour", () => {
    const parties = [
      party("a", { seatedAt: at(SAT_7PM, 10) }),
      party("b", { joinedAt: at(SAT_7PM, 30), seatedAt: at(SAT_7PM, 60) }),
      party("lunch", { joinedAt: at(SAT_7PM, -7 * 60), seatedAt: at(SAT_7PM, -7 * 60 + 5) }),
    ];
    const hours = waitByHour(parties, TZ);
    expect(hours).toHaveLength(24);
    expect(hours[19]).toEqual({ hour: 19, label: "7 PM", avgWait: 20, seated: 2 });
    expect(hours[12]).toEqual({ hour: 12, label: "12 PM", avgWait: 5, seated: 1 });
    expect(hours[3].avgWait).toBeNull(); // not 3 AM: UTC must not leak in
  });
});

describe("partiesByDayHour", () => {
  it("counts every party that joined by local weekday (Mon first) × hour", () => {
    const grid = partiesByDayHour([party("a"), walkedAway("b", 3), party("c", { joinedAt: at(SAT_7PM, 24 * 60) })], TZ);
    expect(grid[5][19]).toBe(2); // Saturday 7 PM
    expect(grid[6][19]).toBe(1); // Sunday 7 PM
    expect(grid.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe("pre-order revenue", () => {
  it("sums seated and waiting parties' orders, not walkaways'", () => {
    const order = [{ itemId: "lemonade", qty: 2 }]; // $9
    const parties = [
      party("seated", { preorder: order }),
      party("waiting", { status: "waiting", seatedAt: null, preorder: order }),
      { ...walkedAway("gone", 2), preorder: order },
    ];
    expect(servedPreorderRevenue(parties, MENU)).toBe(18);
  });
});

describe("estimateAccuracy", () => {
  it("is the share of seated parties within ±5 min of their quote", () => {
    const parties = [
      party("exact"), // waited 20, quoted 20
      party("edge", { quotedMinutes: 15 }), // off by exactly 5 → counts
      party("off", { quotedMinutes: 8 }), // off by 12
      party("old", { quotedMinutes: null }), // no quote → skipped
      walkedAway("gone", 2),
    ];
    const result = estimateAccuracy(parties);
    expect(result.checked).toBe(3);
    expect(result.rate).toBeCloseTo(2 / 3);
  });
});

describe("plain-English takeaways", () => {
  it("names the peak wait hour and the busiest slot", () => {
    const parties = [party("a"), party("b", { seatedAt: at(SAT_7PM, 40) })];
    expect(describeWaitPeak(waitByHour(parties, TZ))).toMatch(/^Waits peak around 7 PM at about 30 min/);
    expect(describeBusiest(partiesByDayHour(parties, TZ))).toMatch(/^Busiest slot: Saturday at 7 PM \(2 parties\)/);
  });

  it("has friendly empty-state text", () => {
    expect(describeWaitPeak(waitByHour([], TZ))).toMatch(/No seated parties yet/);
    expect(describeBusiest(partiesByDayHour([], TZ))).toMatch(/No parties yet/);
  });
});

describe("computeInsights", () => {
  it("only counts parties from the last 7 days (local midnight) up to now", () => {
    const now = SAT_7PM + 60 * 60000;
    const parties = [walkedAway("recent", 3), walkedAway("old", 5), walkedAway("future", 4)];
    parties[1].joinedAt = at(SAT_7PM, -8 * 24 * 60);
    parties[2].joinedAt = at(now, 30);
    const insights = computeInsights(parties, { now, avgCheckPerPerson: 24, menu: MENU, timeZone: TZ });
    expect(insights.walkaways).toBe(1);
    expect(insights.lostRevenue).toBe(72);
    expect(insights.parties).toBe(1);
  });
});
