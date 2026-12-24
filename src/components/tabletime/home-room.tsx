import { defaultPlaces, roomRows } from "@/lib/floor";
import { DEMO_RESTAURANT } from "@/lib/restaurants";
import type { TableView } from "@/lib/tables";
import { cn } from "@/lib/utils";
import { placeStyle, TableFace } from "./floor-room";

const YOUR_TABLE = "T6";
const { tables } = DEMO_RESTAURANT;
const places = defaultPlaces(tables);
const rows = roomRows(tables, places);

// The demo restaurant's room, drawn with the host map's own tables. A picture only: the live map is on the host stand.
export function HomeRoom({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("rounded-2xl bg-sand-deep p-2 lg:rounded-3xl lg:p-4", className)}>
      <div className="relative [--cell:1.3rem] sm:[--cell:1.75rem] lg:[--cell:1.8rem]" style={{ height: `calc(var(--cell) * ${rows})` }}>
        {tables.map((def) => {
          const yours = def.id === YOUR_TABLE;
          const table: TableView = { ...def, status: yours ? "available" : "occupied", since: "", partyId: null, reservedFor: null };
          return (
            <div key={def.id} className="absolute" style={placeStyle(places[def.id], def.seats)}>
              <TableFace table={table} yours={yours} className="max-sm:rounded-lg max-sm:[&>span:last-child]:hidden lg:max-xl:[&>span:last-child]:hidden" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
