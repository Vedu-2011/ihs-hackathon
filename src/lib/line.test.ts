import { describe, expect, it } from "vitest";
import { activeInOrder, startPositionOf, tonightStats } from "./line";
import type { Party } from "./party";
import type { MenuItem } from "./restaurants";

const MENU: MenuItem[] = [{ id: "lemonade", name: "Lemonade", description: "", price: 4.5, group: "Drinks", prepMinutes: 3 }];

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

  it("gives parties that joined in the same instant their own spots, in line order", () => {
    const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => party(id, { joinedAt: minutesAgo(id === "a" ? 30 : 20) }));
    const line = [a, b, c, d];
    // The status page reads its party on its own, so it is a copy, not the one in the list.
    expect(line.map((p) => startPositionOf({ ...p }, line))).toEqual([1, 2, 3, 4]);
    expect(activeInOrder(line).map((p) => startPositionOf(p, line))).toEqual([1, 2, 3, 4]);
    // One that is gone by then still isn't ahead, and a party missing from the list still gets an answer.
    const gone = { ...b, status: "left" as const, leftReason: "self" as const, leftAt: b.joinedAt };
    expect(startPositionOf(c, [a, gone, c, d])).toBe(2);
    expect(startPositionOf(party("new", { joinedAt: minutesAgo(20) }), [a])).toBe(2);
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
    expect(tonightStats(parties, NOW, 24, MENU)).toEqual({
      waitingNow: 1,
      avgWaitMinutes: 15,
      walkaways: 2,
      lostRevenue: 144,
      preorderRevenue: 0,
    });
  });

  it("sums pre-orders for seated and waiting parties, not walkaways or removals", () => {
    const order = (qty: number) => [{ itemId: "lemonade", qty }];
    const parties = [
      party("waiting", { preorder: order(1) }), // $4.50
      party("ready", { status: "notified", notifiedAt: minutesAgo(1), preorder: order(2) }), // $9
      party("seated", { status: "seated", seatedAt: minutesAgo(10), preorder: order(3) }), // $13.50
      party("walked", { status: "left", leftReason: "self", leftAt: minutesAgo(5), preorder: order(4) }),
      party("removed", { status: "left", leftReason: "removed", leftAt: minutesAgo(5), preorder: order(5) }),
      party("yesterday", {
        status: "seated",
        joinedAt: minutesAgo(13 * 60),
        seatedAt: minutesAgo(12.5 * 60),
        preorder: order(6),
      }),
    ];
    expect(tonightStats(parties, NOW, 24, MENU).preorderRevenue).toBe(27);
  });
});
