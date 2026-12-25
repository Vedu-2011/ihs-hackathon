import { describe, expect, it } from "vitest";
import { formError } from "./i18n/start-text";
import { buildMenu, buildTables, checkName, checkRestaurantInput, checkSpend, resizeTables, slugWords, tableCounts, typedSpend } from "./restaurant-input";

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
    [{ avgCheckPerPerson: -30 }, /between \$1 and \$500/],
    [{ avgCheckPerPerson: 5_000_000_000 }, /between \$1 and \$500/],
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

describe("what an owner types for spend per guest", () => {
  it.each([["-30"], ["\u221230"], ["$-5,000,000,000"], ["9999"], ["1,000"], ["5e9"], ["5e1"], ["0x1F"], [",50"], ["1,2,3"], ["."], ["abc"], [""], ["-"]])("turns away %j", (typed) => {
    expect(checkSpend(typedSpend(typed)).ok).toBe(false);
  });

  it.each([["30", 30], ["$42.50", 42.5], [" 1 ", 1], ["500", 500], ["3,50", 3.5], ["42,5", 42.5], ["42.", 42]])("takes %j", (typed, value) => {
    expect(checkSpend(typedSpend(typed))).toEqual({ ok: true, value });
  });
});

describe("why it was turned down, in the owner's language", () => {
  it.each([checkName(""), checkName("x".repeat(200)), checkSpend(-30)])("has Spanish for %j", (checked) => {
    if (checked.ok) throw new Error("should have been turned away");
    expect(formError(checked.error, "en")).toEqual({ text: checked.error, lang: "en" });
    const spanish = formError(checked.error, "es");
    expect(spanish.lang).toBe("es");
    expect(spanish.text).not.toBe(checked.error);
  });

  it("keeps a message with no Spanish in English, and says so", () => {
    expect(formError("Please add at least one table.", "es")).toEqual({ text: "Please add at least one table.", lang: "en" });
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

describe("resizeTables", () => {
  const floor = buildTables([{ seats: 2, count: 3 }, { seats: 4, count: 2 }]); // T1-T3 for 2, T4-T5 for 4

  it("adds new tables with fresh numbers and keeps the old numbers", () => {
    const result = resizeTables(floor, [{ seats: 2, count: 3 }, { seats: 4, count: 2 }, { seats: 6, count: 1 }], new Set());
    expect(result.ok && result.tables.map((t) => `${t.id}:${t.seats}`)).toEqual(["T1:2", "T2:2", "T3:2", "T4:4", "T5:4", "T6:6"]);
  });

  it("removes the highest free table of a size, skipping busy ones", () => {
    const result = resizeTables(floor, [{ seats: 2, count: 2 }, { seats: 4, count: 2 }], new Set(["T3"]));
    expect(result.ok && result.tables.map((t) => t.id)).toEqual(["T1", "T3", "T4", "T5"]);
  });

  it("refuses to remove a table that has guests or a hold", () => {
    const result = resizeTables(floor, [{ seats: 2, count: 3 }], new Set(["T4"]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/table for 4 has guests/);
    expect(resizeTables(floor, [{ seats: 2, count: 3 }], new Set()).ok).toBe(true);
  });

  it("numbers a new table after the highest one left (a freed number starts clean after pruning)", () => {
    const shrunk = resizeTables(floor, [{ seats: 2, count: 3 }, { seats: 4, count: 1 }], new Set());
    expect(shrunk.ok).toBe(true);
    if (!shrunk.ok) return;
    const grown = resizeTables(shrunk.tables, [{ seats: 2, count: 3 }, { seats: 4, count: 1 }, { seats: 8, count: 1 }], new Set());
    expect(grown.ok && grown.tables.at(-1)).toEqual({ id: "T5", number: 5, seats: 8 });
  });

  it("skips a number that still has saved table state (a removed table someone was seated at)", () => {
    const grown = resizeTables(floor, [{ seats: 2, count: 3 }, { seats: 4, count: 2 }, { seats: 8, count: 1 }], new Set(), ["T1", "T7"]);
    expect(grown.ok && grown.tables.at(-1)).toEqual({ id: "T8", number: 8, seats: 8 });
  });
});

describe("review fixes", () => {
  it("caps each table size after adding up repeated rows", () => {
    const twoRows = checkRestaurantInput({ ...good, tables: [{ seats: 2, count: 30 }, { seats: 2, count: 30 }] });
    expect(twoRows.ok).toBe(false);
    if (!twoRows.ok) expect(twoRows.error).toMatch(/Up to 30 tables of each size/);
  });

  it("keeps a menu item's id when the owner renames it", () => {
    const before = buildMenu([{ name: "Lemonade", price: 4, group: "Drinks" }, { name: "Fries", price: 5, group: "Starters" }]);
    const checked = checkRestaurantInput({
      ...good,
      menu: [
        { id: before[0].id, name: "Fresh Lemonade", price: 4.5, group: "Drinks" },
        { name: "Fries", price: 5, group: "Starters" },
        { id: "not a valid id!", name: "Olives", price: 3, group: "Starters" },
      ],
    });
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    const after = buildMenu(checked.value.menu, before);
    expect(after.map((m) => m.id)).toEqual(["lemonade", "fries", "olives"]);
    expect(after[0].name).toBe("Fresh Lemonade");
  });

  it("an explicit id wins over a name match from another row", () => {
    const before = buildMenu([{ name: "Soda", price: 2, group: "Drinks" }, { name: "Tea", price: 2, group: "Drinks" }]);
    // The owner swapped the names: each row still points at its own saved item.
    const after = buildMenu(
      [{ id: "soda", name: "Tea", price: 2, group: "Drinks" }, { id: "tea", name: "Soda", price: 2, group: "Drinks" }],
      before,
    );
    expect(after.map((m) => `${m.id}:${m.name}`)).toEqual(["soda:Tea", "tea:Soda"]);
  });
});
