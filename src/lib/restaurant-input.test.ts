import { describe, expect, it } from "vitest";
import { buildMenu, buildTables, checkRestaurantInput, slugWords, tableCounts } from "./restaurant-input";

const good = {
  name: "  Copper   Kettle  ",
  avgCheckPerPerson: 28,
  timeZone: "America/Chicago",
  tables: [{ seats: 4, count: 3 }, { seats: 2, count: 2 }],
  menu: [{ name: "Iced Tea", price: 3.5, group: "Drinks" }, { name: "", price: 0, group: "Drinks" }],
};

describe("checkRestaurantInput", () => {
  it("cleans a good form: trims the name, sorts tables, drops empty menu rows", () => {
    const result = checkRestaurantInput(good);
    expect(result).toEqual({
      ok: true,
      value: {
        name: "Copper Kettle",
        avgCheckPerPerson: 28,
        timeZone: "America/Chicago",
        tables: [{ seats: 2, count: 2 }, { seats: 4, count: 3 }],
        menu: [{ name: "Iced Tea", price: 3.5, group: "Drinks" }],
      },
    });
  });

  it.each([
    [{ name: "" }, /restaurant's name/],
    [{ name: "x".repeat(61) }, /under 60/],
    [{ avgCheckPerPerson: 0 }, /between \$1 and \$500/],
    [{ timeZone: "Mars/Olympus" }, /time zone/],
    [{ tables: [] }, /at least one table/],
    [{ tables: [{ seats: 3, count: 1 }] }, /2, 4, 6 or 8/],
    [{ tables: [{ seats: 2, count: 31 }] }, /Up to 30/],
    [{ tables: [{ seats: 2, count: 30 }, { seats: 4, count: 30 }, { seats: 6, count: 1 }] }, /60 tables/],
    [{ menu: [{ name: "Soup", price: 0 }] }, /"Soup" needs a price/],
    [{ menu: Array.from({ length: 21 }, (_, i) => ({ name: `I${i}`, price: 1 })) }, /20 menu items/],
  ])("refuses %j with a friendly message", (change, message) => {
    const result = checkRestaurantInput({ ...good, ...change });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });

  it("treats a missing menu as no menu", () => {
    const result = checkRestaurantInput({ ...good, menu: undefined });
    expect(result.ok && result.value.menu).toEqual([]);
  });
});

describe("builders", () => {
  it("numbers tables smallest first and counts them back", () => {
    const tables = buildTables([{ seats: 2, count: 2 }, { seats: 6, count: 1 }]);
    expect(tables).toEqual([
      { id: "T1", number: 1, seats: 2 },
      { id: "T2", number: 2, seats: 2 },
      { id: "T3", number: 3, seats: 6 },
    ]);
    expect(tableCounts(tables)).toEqual([{ seats: 2, count: 2 }, { seats: 6, count: 1 }]);
  });

  it("gives menu items unique ids and keeps an existing item's id on edit", () => {
    const menu = buildMenu([
      { name: "Café Latte", price: 4, group: "Drinks" },
      { name: "café latte", price: 5, group: "Drinks" },
    ]);
    expect(menu.map((m) => m.id)).toEqual(["cafe-latte", "cafe-latte-2"]);
    expect(menu[0].prepMinutes).toBe(3);
    const edited = buildMenu([{ name: "Cafe Latte", price: 6, group: "Drinks" }], [{ ...menu[0], id: "old-id" }]);
    expect(edited[0].id).toBe("old-id");
  });

  it("makes url-safe slug words", () => {
    expect(slugWords("Rosa's Tacos & Grill!")).toBe("rosa-s-tacos-and-grill");
    expect(slugWords("!!!")).toBe("");
  });
});
