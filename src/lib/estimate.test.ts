import { describe, expect, it } from "vitest";
import {
  estimateWait,
  FALLBACK_TURN_MINUTES,
  formatRange,
  sizeFactor,
  turnIntervalMinutes,
} from "./estimate";

const NOW = new Date("2026-11-04T19:00:00Z").getTime();
const minutesAgo = (m: number) => new Date(NOW - m * 60000).toISOString();

describe("turnIntervalMinutes", () => {
  it("falls back to 6 min with no seated history", () => {
    expect(turnIntervalMinutes([], NOW)).toBe(FALLBACK_TURN_MINUTES);
  });

  it("falls back to 6 min with only one seated event", () => {
    expect(turnIntervalMinutes([minutesAgo(3)], NOW)).toBe(6);
  });

  it("averages the gaps between the last 5 seated events (4 intervals)", () => {
    // Oldest event (60 min ago) is outside the last 5 and must be ignored.
    const seated = [60, 40, 30, 24, 20, 12].map(minutesAgo);
    // Last 5: 40, 30, 24, 20, 12 min ago → gaps 10, 6, 4, 8 → average 7.
    expect(turnIntervalMinutes(seated, NOW)).toBe(7);
  });

  it("ignores seated events older than 12 hours", () => {
    const seated = [13 * 60, 12 * 60 + 30, 5].map(minutesAgo);
    expect(turnIntervalMinutes(seated, NOW)).toBe(6);
  });

  it("does not depend on input order", () => {
    const seated = [10, 20, 30].map(minutesAgo).reverse();
    expect(turnIntervalMinutes(seated, NOW)).toBe(10);
  });
});

describe("turnIntervalMinutes with the room", () => {
  const room = (tables: number, waited: number | null = null) => ({ tables, waitingSince: waited === null ? null : minutesAgo(waited) });

  it("is not fooled by an opening rush: six parties seated in one minute", () => {
    const seated = [1, 0.8, 0.6, 0.4, 0.2, 0].map(minutesAgo);
    expect(turnIntervalMinutes(seated, NOW)).toBeCloseTo(0.2);
    expect(turnIntervalMinutes(seated, NOW, room(6))).toBe(5); // 30-minute meals at 6 tables
  });

  it("grows while someone waits and nobody is seated", () => {
    const seated = [40, 30, 20].map(minutesAgo); // every 10 min, then nothing for 20
    expect(turnIntervalMinutes(seated, NOW, room(11, 5))).toBe(10);
    expect(turnIntervalMinutes(seated, NOW, room(11, 25))).toBeCloseTo((10 + 10 + 20) / 3);
  });

  it("leaves out the quiet hours between lunch and dinner", () => {
    const seated = [200, 190, 20, 10].map(minutesAgo);
    expect(turnIntervalMinutes(seated, NOW, room(11))).toBe(10);
    // The first dinner guest came just before being seated: still a quiet gap.
    const stays = [{ joinedAt: minutesAgo(22), seatedAt: minutesAgo(20) }];
    expect(turnIntervalMinutes(seated, NOW, { ...room(11), stays })).toBe(10);
  });

  it("keeps a long gap when someone was in line for it", () => {
    const seated = [130, 65, 0].map(minutesAgo);
    const stays = seated.map((seatedAt) => ({ joinedAt: minutesAgo(135), seatedAt }));
    expect(turnIntervalMinutes(seated, NOW, { ...room(11), stays })).toBe(60); // an hour at most
    // Nobody who got a table was kept waiting: just quiet.
    const quick = seated.map((seatedAt) => ({ joinedAt: seatedAt, seatedAt }));
    expect(turnIntervalMinutes(seated, NOW, { ...room(11), stays: quick })).toBe(6);
  });

  it("grows from the first guess too, when nobody has been seated yet", () => {
    expect(turnIntervalMinutes([], NOW, room(11, 5))).toBe(6);
    expect(turnIntervalMinutes([], NOW, room(11, 40))).toBe(23);
  });
});

describe("sizeFactor", () => {
  it.each([
    [1, 0.9],
    [2, 0.9],
    [3, 1.0],
    [4, 1.0],
    [5, 1.3],
    [6, 1.3],
    [7, 1.6],
    [8, 1.6],
  ])("party of %i → ×%f", (size, factor) => {
    expect(sizeFactor(size)).toBe(factor);
  });
});

describe("estimateWait", () => {
  it("fallback party of 2 at #1 → 5–6 min (6 × 0.9 = 5.4 ± 15%)", () => {
    expect(estimateWait(1, 2, 6)).toEqual({ low: 5, high: 6, mid: 6 });
  });

  it("rounds the ±15% range to whole minutes", () => {
    // 3 × 6 × 1.0 = 18 → 15.3–20.7 → 15–21
    expect(estimateWait(3, 4, 6)).toEqual({ low: 15, high: 21, mid: 18 });
  });

  it("never shows less than 1 minute", () => {
    // 1 × 0.5 × 0.9 = 0.45 → would round to 0
    expect(estimateWait(1, 2, 0.5)).toEqual({ low: 1, high: 1, mid: 1 });
  });

  it("grows with position and party size", () => {
    expect(estimateWait(2, 8, 6).mid).toBeGreaterThan(estimateWait(2, 2, 6).mid);
    expect(estimateWait(4, 2, 6).mid).toBeGreaterThan(estimateWait(1, 2, 6).mid);
  });
});

describe("formatRange", () => {
  it("shows a range, or a single number when both ends match", () => {
    expect(formatRange({ low: 5, high: 6 })).toBe("about 5–6 min");
    expect(formatRange({ low: 1, high: 1 })).toBe("about 1 min");
    expect(formatRange({ low: 1, high: 1, tableFree: true })).toBe("a table is free now");
  });
});
