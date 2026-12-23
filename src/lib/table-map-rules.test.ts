import { describe, expect, it } from "vitest";
import { defaultPlaces, samePlaces } from "./floor";
import { whyNotHere, type TableView } from "./tables";

const view = (over: Partial<TableView>): TableView => ({ id: "T1", number: 1, seats: 4, status: "available", ...over }) as TableView;

describe("samePlaces", () => {
  const tables = [view({}), view({ id: "T2", number: 2 })];
  it("spots a moved table and ignores equal copies", () => {
    const places = defaultPlaces(tables);
    expect(samePlaces(tables, places, structuredClone(places))).toBe(true);
    expect(samePlaces(tables, places, { ...places, T2: { ...places.T2, y: places.T2.y + 1 } })).toBe(false);
  });
});

describe("whyNotHere (dropping a party on a table)", () => {
  const party = { id: "p1", name: "Dana", size: 4, tableId: null } as unknown as Parameters<typeof whyNotHere>[0];
  const heldFor = (partyId: string, name: string) => view({ reservedFor: { partyId, name, size: 2 } });

  it("lets a party sit at a free table that is big enough", () => {
    const table = view({ reservedFor: null });
    expect(whyNotHere(party, table, [table])).toBeNull();
  });

  it("explains taken, cleaning, held and too small", () => {
    const why = (table: TableView) => whyNotHere(party, table, [table]);
    expect(why(view({ status: "occupied" }))).toBe("Table 1 is taken.");
    expect(why(view({ status: "cleaning" }))).toBe("Table 1 is still being cleaned.");
    expect(why(heldFor("p2", "Theo"))).toBe("Table 1 is held for Theo.");
    expect(why(view({ seats: 2 }))).toBe("Table 1 seats 2, too small for a party of 4.");
  });

  it("keeps a party that was told a table at that table", () => {
    const told = { ...party, tableId: "T1" };
    const other = view({ id: "T2", number: 2 });
    const own = heldFor("p1", "Dana");
    expect(whyNotHere(told, own, [own, other])).toBeNull();
    expect(whyNotHere(told, other, [own, other])).toBe("Dana was already told Table 1.");
    // The owner removed Table 1 after they were told: any free table will do now.
    expect(whyNotHere(told, other, [other])).toBeNull();
  });
});
