"use client";

import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from "recharts";
import type { HourWait } from "@/lib/insights";
import { cn } from "@/lib/utils";
import { hourLabel, WEEKDAY_NAMES, WEEKDAY_SHORT } from "@/lib/zoned-time";

// Palette tokens from globals.css (SVG fills accept CSS variables).
const NAVY = "var(--navy)";
const CORAL = "var(--coral)";
const INK = "var(--ink)";

// Hours to show: at least 9 AM–9 PM (so a little live data doesn't stretch into one giant
// column), widened to include any hour that has data.
export function activeHourRange(counts: number[]): [number, number] {
  const used = counts.flatMap((c, hour) => (c > 0 ? [hour] : []));
  return [Math.min(9, ...used), Math.max(21, ...used)];
}

export function WaitByHourChart({ hours }: { hours: HourWait[] }) {
  const [first, last] = activeHourRange(hours.map((h) => h.seated));
  const data = hours.slice(first, last + 1).map((h) => ({ label: h.label.replace(" ", ""), avgWait: h.avgWait ?? 0 }));
  // The longest-wait hour is drawn in coral; the rest in navy.
  const peak = Math.max(...data.map((d) => d.avgWait));

  return (
    <BarChart
      data={data}
      responsive
      style={{ width: "100%", height: 260 }}
      margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
      accessibilityLayer
    >
      <CartesianGrid vertical={false} stroke={NAVY} strokeOpacity={0.08} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" fontSize={14} tick={{ fill: INK }} />
      <YAxis tickLine={false} axisLine={false} fontSize={14} allowDecimals={false} unit=" min" width={64} tick={{ fill: INK }} />
      <Tooltip
        isAnimationActive={false}
        cursor={{ fill: NAVY, fillOpacity: 0.06 }}
        formatter={(value) => [`${value} min`, "Avg wait"]}
        contentStyle={{ border: "none", borderRadius: 8, fontSize: 14, boxShadow: "0 8px 24px var(--shadow-color)" }}
      />
      <Bar dataKey="avgWait" isAnimationActive={false} radius={[4, 4, 0, 0]}>
        {data.map((d) => (
          <Cell key={d.label} fill={d.avgWait === peak ? CORAL : NAVY} />
        ))}
      </Bar>
    </BarChart>
  );
}

// Day × hour grid: darker = more parties joined then.
export function BusyHeatmap({ grid }: { grid: number[][] }) {
  const columnTotals = grid[0].map((_, hour) => grid.reduce((sum, row) => sum + row[hour], 0));
  const [first, last] = activeHourRange(columnTotals);
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const max = Math.max(1, ...grid.flat());

  return (
    <div className="w-full">
      <div
        className="grid gap-0.5 text-xs sm:gap-1 sm:text-sm"
        style={{ gridTemplateColumns: `2.25rem repeat(${hours.length}, minmax(0, 1fr))` }}
        role="table"
        aria-label="Parties by day and hour"
      >
        <div className="contents" role="row">
          <span role="cell" />
          {hours.map((hour) => (
            <span key={hour} className="relative text-center whitespace-nowrap text-ink" role="columnheader" aria-label={hourLabel(hour)}>
              {/* Every other label so they fit on a phone. The rest are there for screen readers only. */}
              {(hour - first) % 2 === 0 ? (
                hourLabel(hour).replace(" ", "").replace("M", "").toLowerCase()
              ) : (
                <span className="sr-only">{hourLabel(hour)}</span>
              )}
            </span>
          ))}
        </div>
        {grid.map((row, day) => (
          <div key={day} className="contents" role="row">
            <span className="self-center font-semibold text-navy" role="rowheader">
              {WEEKDAY_SHORT[day]}
            </span>
            {hours.map((hour) => {
              const count = row[hour];
              return (
                <span
                  key={hour}
                  role="cell"
                  title={`${WEEKDAY_NAMES[day]} ${hourLabel(hour)}: ${count} ${count === 1 ? "party" : "parties"}`}
                  aria-label={`${WEEKDAY_NAMES[day]} ${hourLabel(hour)}: ${count} parties`}
                  className={cn("aspect-square rounded-[4px] sm:rounded-md", count === 0 && "bg-foam")}
                  style={count > 0 ? { backgroundColor: CORAL, opacity: 0.2 + 0.8 * (count / max) } : undefined}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-xs text-ink">
        <span>Fewer</span>
        {[0.2, 0.45, 0.7, 1].map((o) => (
          <span key={o} className="size-3 rounded-[4px]" style={{ backgroundColor: CORAL, opacity: o }} />
        ))}
        <span>More parties</span>
      </div>
    </div>
  );
}
