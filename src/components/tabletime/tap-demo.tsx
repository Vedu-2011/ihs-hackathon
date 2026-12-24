"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { defaultPlaces, roomRows } from "@/lib/floor";
import { DEMO_RESTAURANT } from "@/lib/restaurants";
import type { TableView } from "@/lib/tables";
import { placeStyle, TableFace } from "./floor-room";
import { HomePhone } from "./home-phone";

const { tables } = DEMO_RESTAURANT;
const places = defaultPlaces(tables);
const rows = roomRows(tables, places);

// The host's screen and the guest's phone at the same moment. The visitor is the host: one tap turns the phone green.
// A copy of the two real screens with nothing behind it; the live ones are /host/demo and /r/demo.
export function TapDemo() {
  const [told, setTold] = useState(false);
  const phone = useRef<HTMLDivElement>(null);

  function tap() {
    setTold(!told);
    // On a small screen the end of Alex's phone may be out of view, and the change is the whole point.
    const box = phone.current?.getBoundingClientRect();
    if (box && (box.top < 0 || box.bottom > window.innerHeight)) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      phone.current?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="overflow-hidden rounded-3xl bg-navy-deep text-ink shadow-[0_40px_60px_-28px_rgb(0_0_0/0.6)] lg:col-span-8">
        <div className="flex items-center justify-between bg-navy-deep px-5 py-5 font-display text-xl leading-none font-extrabold text-surface sm:px-6">
          <p>White Crab</p>
          <p>Host stand</p>
        </div>
        <div className="flex flex-col gap-4 bg-sand p-3 sm:p-6">
          <div className="flex min-h-20 flex-col justify-between gap-3 rounded-2xl bg-sea-tint p-4 sm:flex-row sm:items-center sm:pl-5">
            <p role="status" className="text-lg leading-snug font-semibold text-navy">
              {told ? "Alex knows. Table 6 is held." : "Table 6 is ready for Alex, party\u00a0of\u00a03"}
            </p>
            <Button variant={told ? "navy" : "default"} className="h-13 px-6 text-lg" onClick={tap}>
              {told ? "Do it again" : "Notify Alex"}
            </Button>
          </div>
          {/* A phone shows the two rows around table 6, so Alex's screen fits right under the button. */}
          <div aria-hidden className="rounded-2xl bg-sand-deep p-2 sm:p-4">
            <div className="relative h-[calc(var(--cell)*7)] overflow-hidden [--cell:1rem] sm:h-[calc(var(--cell)*var(--rows))] sm:[--cell:1.7rem]" style={{ "--rows": rows } as React.CSSProperties}>
              {tables.map((def) => {
                const six = def.id === "T6";
                const table: TableView = {
                  ...def,
                  status: six ? "available" : "occupied",
                  since: "",
                  partyId: null,
                  reservedFor: six && told ? { partyId: "", name: "Alex", size: 3 } : null,
                };
                // The row of small tables is a little narrower than the room, so nudge it to the middle.
                return (
                  <div key={def.id} className="absolute" style={{ ...placeStyle(places[def.id], def.seats), marginLeft: def.seats <= 2 ? "calc(var(--cell) * 0.8)" : undefined }}>
                    <TableFace table={table} className="max-sm:rounded-lg [&>span:last-child]:text-[0.9375rem] max-sm:[&>span:last-child]:hidden" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <div ref={phone} role="img" aria-label={told ? "Alex's phone: Your table is ready, Table 6" : "Alex's phone: number 1 in line"} className="scroll-my-4 lg:col-span-4">
        <HomePhone ready={told} className="mx-auto h-[25.5rem] w-full max-w-[19rem] max-lg:[&_.called>:first-child]:block lg:h-full lg:max-w-none" />
      </div>
    </div>
  );
}
