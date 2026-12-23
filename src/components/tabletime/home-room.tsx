import { defaultPlaces, roomRows } from "@/lib/floor";
import { DEMO_RESTAURANT } from "@/lib/restaurants";
import type { TableView } from "@/lib/tables";
import { placeStyle, TableFace } from "./floor-room";

const YOUR_TABLE = "T6";
const { tables } = DEMO_RESTAURANT;
const places = defaultPlaces(tables);
const rows = roomRows(tables, places);

// The demo restaurant's room, drawn with the host map's own tables and tipped back like a model on
// a desk. A picture only: the live map is on the host stand.
export function HomeRoom({ className }: { className?: string }) {
  return (
    <div aria-hidden className={className}>
      <div className="[perspective:1500px]">
        <div className="origin-top rounded-3xl bg-sand-deep p-3 [transform:rotateX(46deg)_rotateZ(-9deg)] sm:p-6">
          <div
            className="relative [--cell:1.5rem] sm:[--cell:2.75rem] lg:[--cell:3.75rem]"
            style={{ height: `calc(var(--cell) * ${rows})` }}
          >
            {tables.map((def, i) => {
              const yours = def.id === YOUR_TABLE;
              const table: TableView = { ...def, status: yours ? "available" : "occupied", since: null, partyId: null, reservedFor: null };
              return (
                <div
                  key={def.id}
                  className="absolute motion-safe:animate-table-settle"
                  style={{ ...placeStyle(places[def.id], def.seats), animationDelay: `${i * 40}ms` }}
                >
                  <TableFace table={table} className="lg:[&>span:first-child]:text-4xl lg:[&>span:last-child]:text-lg" />
                  {yours && (
                    <div className="absolute inset-0 motion-safe:animate-table-lit" style={{ animationDelay: "800ms" }}>
                      <span className="absolute inset-0 rounded-2xl shadow-[0_0_70px_18px_rgb(255_107_74/0.45)]" />
                      <span className="relative block h-full">
                        <TableFace table={table} yours className="lg:[&>span:first-child]:text-4xl lg:[&>span:last-child]:text-lg" />
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
