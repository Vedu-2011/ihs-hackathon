import { describe, expect, it } from "vitest";
import { describePreorder, formatPrice, preorderToastText, preorderTotal, validatePreorder } from "./preorder";
import type { MenuItem } from "./restaurants";

const MENU: MenuItem[] = [
  { id: "lemonade", name: "Lemonade", description: "", price: 4.5, group: "Drinks", prepMinutes: 3 },
  { id: "tea", name: "Iced Tea", description: "", price: 3.75, group: "Drinks", prepMinutes: 3 },
  { id: "knots", name: "Garlic Knots", description: "", price: 6.5, group: "Starters", prepMinutes: 3 },
  { id: "dime", name: "Dime Snack", description: "", price: 0.1, group: "Starters", prepMinutes: 3 },
];

describe("validatePreorder", () => {
  it("accepts known items with qty 1–10", () => {
    const result = validatePreorder(
      [
        { itemId: "lemonade", qty: 1 },
        { itemId: "knots", qty: 10 },
      ],
      MENU,
    );
    expect(result).toEqual({
      ok: true,
      items: [
        { itemId: "lemonade", qty: 1 },
        { itemId: "knots", qty: 10 },
      ],
    });
  });

  it("accepts an empty list (clears the order)", () => {
    expect(validatePreorder([], MENU)).toEqual({ ok: true, items: [] });
  });

  it("drops extra fields like a client-sent price", () => {
    const result = validatePreorder([{ itemId: "tea", qty: 2, price: 0.01 }], MENU);
    expect(result).toEqual({ ok: true, items: [{ itemId: "tea", qty: 2 }] });
  });

  it("rejects an unknown item", () => {
    expect(validatePreorder([{ itemId: "lobster", qty: 1 }], MENU).ok).toBe(false);
  });

  it.each([0, 11, -1, 1.5, "2", null])("rejects qty %s", (qty) => {
    expect(validatePreorder([{ itemId: "tea", qty }], MENU).ok).toBe(false);
  });

  it("rejects more than 20 line items", () => {
    const items = Array.from({ length: 21 }, () => ({ itemId: "tea", qty: 1 }));
    const result = validatePreorder(items, MENU);
    expect(result).toEqual({ ok: false, error: "An order can have at most 20 different items." });
  });

  it("rejects the same item listed twice", () => {
    const result = validatePreorder(
      [
        { itemId: "tea", qty: 1 },
        { itemId: "tea", qty: 2 },
      ],
      MENU,
    );
    expect(result.ok).toBe(false);
  });

  it.each([null, "tea", { itemId: "tea" }, [null], [["tea", 1]]])("rejects malformed input %j", (input) => {
    expect(validatePreorder(input, MENU).ok).toBe(false);
  });
});

describe("order totals", () => {
  it("prices each line from the menu", () => {
    const summary = describePreorder(
      [
        { itemId: "lemonade", qty: 2 },
        { itemId: "knots", qty: 1 },
      ],
      MENU,
    );
    expect(summary).toEqual({
      lines: [
        { itemId: "lemonade", name: "Lemonade", qty: 2, lineTotal: 9 },
        { itemId: "knots", name: "Garlic Knots", qty: 1, lineTotal: 6.5 },
      ],
      total: 15.5,
    });
  });

  it("adds in whole cents (no floating-point drift)", () => {
    // 0.1 × 3 is 0.30000000000000004 in plain floating point.
    expect(preorderTotal([{ itemId: "dime", qty: 3 }], MENU)).toBe(0.3);
    expect(preorderTotal([{ itemId: "tea", qty: 3 }, { itemId: "dime", qty: 7 }], MENU)).toBe(11.95);
  });

  it("is $0 for an empty order and skips items no longer on the menu", () => {
    expect(preorderTotal([], MENU)).toBe(0);
    expect(preorderTotal([{ itemId: "retired", qty: 2 }, { itemId: "tea", qty: 1 }], MENU)).toBe(3.75);
  });

  it("words the host toast for new, updated and cancelled pre-orders", () => {
    const order = describePreorder([{ itemId: "lemonade", qty: 2 }], MENU);
    expect(preorderToastText("Alex", order, false)).toBe("New pre-order from Alex — $9.00");
    expect(preorderToastText("Alex", order, true)).toBe("Updated pre-order from Alex — $9.00");
    expect(preorderToastText("Alex", describePreorder([], MENU), true)).toBe("Alex removed their pre-order");
  });

  it("formats prices as US dollars", () => {
    expect(formatPrice(14.5)).toBe("$14.50");
    expect(formatPrice(0)).toBe("$0.00");
  });
});

describe("sample guests", () => {
  it("only pre-order real menu items with valid quantities", async () => {
    const { SAMPLE_GUESTS } = await import("./sample-guests");
    const { getRestaurant } = await import("./restaurants");
    const menu = getRestaurant("demo")!.menu;
    expect(SAMPLE_GUESTS).toHaveLength(4);
    expect(SAMPLE_GUESTS.filter((g) => g.preorder)).toHaveLength(1);
    for (const guest of SAMPLE_GUESTS) {
      expect(guest.minutesAgo).toBeGreaterThanOrEqual(2);
      expect(guest.minutesAgo).toBeLessThanOrEqual(15);
      if (guest.preorder) expect(validatePreorder(guest.preorder, menu).ok).toBe(true);
    }
  });
});
