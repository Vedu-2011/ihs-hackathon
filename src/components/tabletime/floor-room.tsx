import type { ComponentProps, CSSProperties } from "react";
import { GRID_COLS, tableSize, type Place } from "@/lib/floor";
import type { TableView } from "@/lib/tables";
import { cn } from "@/lib/utils";

// The room itself: a positioned box with one snap-grid cell = 1/16 of its width by --cell.
// Shared by the live map and the editor, so a table stands in the same place in both.
export function Room({ rows, className, style, ...props }: ComponentProps<"ul"> & { rows: number }) {
  return (
    <div className="rounded-2xl bg-sand-deep p-2 sm:p-3">
      <ul
        className={cn("relative [--cell:1.625rem] 2xl:[--cell:2.125rem]", className)}
        style={{ height: `calc(var(--cell) * ${rows})`, ...style }}
        {...props}
      />
    </div>
  );
}

export function placeStyle({ x, y }: Place, seats: number): CSSProperties {
  const { w, h } = tableSize(seats);
  return {
    left: `${(x / GRID_COLS) * 100}%`,
    top: `calc(var(--cell) * ${y})`,
    width: `${(w / GRID_COLS) * 100}%`,
    height: `calc(var(--cell) * ${h})`,
  };
}

type Look = "free" | "seated" | "cleaning" | "held";

export function lookOf(table: TableView): Look {
  if (table.reservedFor) return "held";
  return table.status === "available" ? "free" : table.status === "occupied" ? "seated" : "cleaning";
}

const LOOKS: Record<Look, { text: string; body: string; chair: string }> = {
  free: { text: "Free", body: "bg-sea-tint text-sea-darker", chair: "bg-sea" },
  seated: { text: "Seated", body: "bg-navy text-surface", chair: "bg-navy" },
  cleaning: { text: "Cleaning", body: "bg-coral-tint text-coral-deep", chair: "bg-coral" },
  held: { text: "Held", body: "bg-sea-deep text-surface", chair: "bg-sea-deep" },
};

const YOURS = { text: "Yours", body: "bg-coral text-navy", chair: "bg-coral" };

// "Table 5, 4 seats, held for Alex": what a screen reader hears.
export function describeTable(table: TableView): string {
  const look = lookOf(table);
  const state = table.reservedFor ? `held for ${table.reservedFor.name}` : LOOKS[look].text.toLowerCase();
  return `Table ${table.number}, ${table.seats} seats, ${state}`;
}

function Chairs({ count, className }: { count: number; className: string }) {
  return (
    <span className="flex h-1.5 justify-evenly px-2">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cn("h-full w-3 rounded-sm sm:w-5", className)} />
      ))}
    </span>
  );
}

// One table seen from above: chairs on two sides, its number and its state in words. Purely
// visual (hidden from screen readers); the parent carries describeTable().
// `yours` = the coral table on the home page: the one the reader is waiting for.
export function TableFace({
  table,
  plain = false,
  yours = false,
  className,
}: {
  table: TableView;
  plain?: boolean;
  yours?: boolean;
  className?: string;
}) {
  const look = yours ? YOURS : LOOKS[lookOf(table)];
  // In the editor the state doesn't matter, only where the table stands.
  const body = plain ? "bg-surface text-navy" : look.body;
  const chair = plain ? "bg-sky" : look.chair;
  const shown = Math.min(table.seats, 12);
  return (
    <span aria-hidden className="flex h-full flex-col gap-0.5 p-0.5">
      <Chairs count={Math.ceil(shown / 2)} className={chair} />
      <span
        className={cn(
          "flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl px-0.5 text-center transition-[background-color,color,box-shadow] duration-200",
          body,
          className,
        )}
      >
        <span className="font-display text-xl leading-none font-extrabold tabular-nums 2xl:text-3xl">{table.number}</span>
        <span className="mt-1 w-full truncate text-[0.6875rem] leading-tight font-semibold sm:text-sm 2xl:text-base">
          {plain ? `${table.seats} seats` : table.reservedFor ? `Held: ${table.reservedFor.name}` : look.text}
        </span>
      </span>
      <Chairs count={Math.floor(shown / 2)} className={chair} />
    </span>
  );
}
