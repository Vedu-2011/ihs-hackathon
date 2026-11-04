import { describe, expect, it } from "vitest";
import { cookMinutes, fireOrder, foodEtaMinutes, minutesUntil, ordersInKitchen } from "./food";
import type { Party } from "./party";
import type { MenuItem } from "./restaurants";

const MENU: MenuItem[] = [
  { id: "soda", name: "Soda", description: "", price: 3, group: "Drinks", prepMinutes: 2 },
  { id: "cakes", name: "Crab Cakes", description: "", price: 14.5, group: "Starters", prepMinutes: 14 },
  { id: "chowder", name: "Chowder", description: "", price: 7.5, group: "Starters", prepMinutes: 8 },
];
const NOW = new Date("2026-11-05T02:00:00Z").getTime();
const minutesFromNow = (m: number) => new Date(NOW + m * 60000).toISOString();

// A party whose order the kitchen fired `firedAgo` minutes ago, ready `readyIn` minutes from now.
function fired(id: string, firedAgo: number, readyIn: number): Party {
  return {
    id,
    restaurantSlug: "demo",
    name: id,
    size: 2,
    status: "notified",
    leftReason: null,
    joinedAt: minutesFromNow(-40),
    notifiedAt: minutesFromNow(-firedAgo),
    seatedAt: null,
    leftAt: null,
    quotedMinutes: 10,
    preorder: [{ itemId: "soda", qty: 1 }],
    foodReadyAt: minutesFromNow(readyIn),
  };
}

describe("cookMinutes", () => {
  it("is the longest prep time in the order", () => {
    expect(cookMinutes([{ itemId: "soda", qty: 2 }, { itemId: "chowder", qty: 1 }], MENU)).toBe(8);
  });

  it("is null for an empty order or unknown items", () => {
    expect(cookMinutes([], MENU)).toBeNull();
    expect(cookMinutes([{ itemId: "retired", qty: 1 }], MENU)).toBeNull();
  });
});

describe("kitchen queue", () => {
  it("counts orders fired in the last 20 min that aren't ready yet, except our own", () => {
    const parties = [
      fired("cooking", 5, 4), // counts
      fired("done", 10, -1), // already ready
      fired("old", 25, 2), // fired more than 20 min ago
      fired("me", 1, 6), // our own order
      { ...fired("not-fired", 0, 0), foodReadyAt: null, notifiedAt: null },
    ];
    expect(ordersInKitchen(parties, NOW, "me")).toBe(1);
  });
});

describe("food ETA", () => {
  const order = [
    { itemId: "soda", qty: 1 },
    { itemId: "cakes", qty: 1 },
  ];

  it("is the longest prep time when the kitchen is empty", () => {
    expect(foodEtaMinutes(order, MENU, [], NOW)).toBe(14);
  });

  it("adds 1 minute per other order still cooking", () => {
    const parties = [fired("a", 2, 5), fired("b", 3, 6), fired("c", 4, 7)];
    expect(foodEtaMinutes(order, MENU, parties, NOW)).toBe(17);
  });

  it("caps the queue delay at +8 minutes", () => {
    const parties = Array.from({ length: 12 }, (_, i) => fired(`p${i}`, 2, 5));
    expect(foodEtaMinutes(order, MENU, parties, NOW)).toBe(22);
  });

  it("is null when there's nothing to cook", () => {
    expect(foodEtaMinutes([], MENU, [fired("a", 2, 5)], NOW)).toBeNull();
    expect(fireOrder([], MENU, [], NOW)).toBeNull();
  });

  it("fireOrder stores the ready time ETA minutes from now", () => {
    expect(fireOrder(order, MENU, [fired("a", 2, 5)], NOW)).toBe(minutesFromNow(15));
  });

  it("counts down in whole minutes and stops at 0", () => {
    expect(minutesUntil(minutesFromNow(6), NOW)).toBe(6);
    expect(minutesUntil(minutesFromNow(5.2), NOW)).toBe(6);
    expect(minutesUntil(minutesFromNow(-3), NOW)).toBe(0);
  });
});
