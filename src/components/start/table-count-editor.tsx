"use client";

import { Minus, Plus } from "lucide-react";
import { LIMITS, type TableCount } from "@/lib/restaurant-input";

const SIZE_LABEL: Record<number, string> = { 2: "Tables for 2", 4: "Tables for 4", 6: "Tables for 6", 8: "Tables for 8" };

// One row per table size with − / + buttons. Used by /start and owner settings.
export function TableCountEditor({
  counts,
  onChange,
  minimums = {},
}: {
  counts: Record<number, number>;
  onChange: (next: Record<number, number>) => void;
  // A size can't go below this (settings: tables with guests at them can't be removed).
  minimums?: Record<number, number>;
}) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  function step(seats: number, by: number) {
    const next = Math.max(minimums[seats] ?? 0, Math.min(LIMITS.tablesPerSizeMax, (counts[seats] ?? 0) + by));
    onChange({ ...counts, [seats]: next });
  }

  return (
    <div className="flex flex-col gap-2">
      {LIMITS.seatSizes.map((seats) => {
        const count = counts[seats] ?? 0;
        const atMin = count <= (minimums[seats] ?? 0);
        return (
          <div key={seats} className="flex items-center justify-between gap-3 rounded-2xl bg-foam px-4 py-3">
            <span className="font-semibold text-navy">{SIZE_LABEL[seats]}</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => step(seats, -1)}
                disabled={atMin}
                aria-label={`One fewer table for ${seats}`}
                className="flex size-11 items-center justify-center rounded-full bg-surface text-navy shadow-soft transition-transform active:scale-95 disabled:opacity-40"
              >
                <Minus className="size-5" aria-hidden />
              </button>
              <span className="w-8 text-center font-display text-2xl font-extrabold text-navy tabular-nums" aria-live="polite">
                {count}
              </span>
              <button
                type="button"
                onClick={() => step(seats, 1)}
                disabled={count >= LIMITS.tablesPerSizeMax || total >= LIMITS.tablesTotalMax}
                aria-label={`One more table for ${seats}`}
                className="flex size-11 items-center justify-center rounded-full bg-navy text-surface shadow-soft transition-transform active:scale-95 disabled:opacity-40"
              >
                <Plus className="size-5" aria-hidden />
              </button>
            </div>
          </div>
        );
      })}
      <p className="text-sm text-muted-foreground">
        {total === 1 ? "1 table" : `${total} tables`} in all · up to {LIMITS.tablesTotalMax}
      </p>
    </div>
  );
}

export const countsToRecord = (counts: TableCount[]) =>
  Object.fromEntries(counts.map((c) => [c.seats, c.count])) as Record<number, number>;

export const recordToCounts = (record: Record<number, number>): TableCount[] =>
  LIMITS.seatSizes.map((seats) => ({ seats, count: record[seats] ?? 0 }));
