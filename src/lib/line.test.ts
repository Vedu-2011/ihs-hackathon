import { describe, expect, it } from "vitest";
import { lineWithEstimates, startPositionOf, tonightStats } from "./line";
import type { Party } from "./party";

const NOW = new Date("2026-11-04T19:00:00Z").getTime();
const minutesAgo = (m: number) => new Date(NOW - m * 60000).toISOString();

function party(id: string, overrides: Partial<Party>): Party {
  return {
    id,
    restaurantSlug: "demo",
    name: id,
    size: 2,
    status: "waiting",
    leftReason: null,
    joinedAt: minutesAgo(30),
    notifiedAt: null,
    seatedAt: null,
    leftAt: null,
    quotedMinutes: null,
    preorder: [],
    ...overrides,
  };
}

describe("startPositionOf", () => {
  it("counts only parties still in line when this party joined", () => {
    const a = party("a", { joinedAt: minutesAgo(30), status: "seated", seatedAt: minutesAgo(25) });
    const b = party("b", { joinedAt: minutesAgo(28) });
    const c = party("c", { joinedAt: minutesAgo(20) }); // a was already seated by then
    expect(startPositionOf(c, [a, b, c])).toBe(2);
    expect(startPositionOf(b, [a, b, c])).toBe(2);
  });
});

describe("lineWithEstimates", () => {
  it("orders active parties by join time and skips seated/left", () => {
    const parties = [
      party("late", { joinedAt: minutesAgo(5) }),
      party("gone", { joinedAt: minutesAgo(40), status: "left", leftReason: "self", leftAt: minutesAgo(1) }),
      party("early", { joinedAt: minutesAgo(10), status: "notified" }),
    ];
    const line = lineWithEstimates(parties, NOW);
    expect(line.map((p) => [p.id, p.position])).toEqual([
      ["early", 1],
      ["late", 2],
    ]);
    expect(line[0].estimate).toEqual({ low: 5, high: 6, mid: 6 });
  });
});

describe("tonightStats", () => {
  it("counts self/no-show walkaways and their lost revenue, not removals", () => {
    const parties = [
      party("w1", { status: "left", leftReason: "self", leftAt: minutesAgo(5), size: 4 }),
      party("w2", { status: "left", leftReason: "no_show", leftAt: minutesAgo(5), size: 2 }),
      party("oops", { status: "left", leftReason: "removed", leftAt: minutesAgo(5), size: 6 }),
      party("s1", { status: "seated", joinedAt: minutesAgo(30), seatedAt: minutesAgo(10) }),
      party("s2", { status: "seated", joinedAt: minutesAgo(20), seatedAt: minutesAgo(10) }),
      party("now", {}),
    ];
    expect(tonightStats(parties, NOW, 24)).toEqual({
      waitingNow: 1,
      avgWaitMinutes: 15,
      walkaways: 2,
      lostRevenue: 144,
    });
  });
});
