"use client";

import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import type { HourWait } from "@/lib/insights";
import { cn } from "@/lib/utils";
import { hourLabel, WEEKDAY_NAMES, WEEKDAY_SHORT } from "@/lib/zoned-time";

const ACCENT = "#059669"; // emerald-600, the app's accent color

// Hours to show: at least 9 AM–9 PM (so a little live data doesn't stretch into one giant
// column), widened to include any hour that has data.
export function activeHourRange(counts: number[]): [number, number] {
  const used = counts.flatMap((c, hour) => (c > 0 ? [hour] : []));
  return [Math.min(9, ...used), Math.max(21, ...used)];
}

export function WaitByHourChart({ hours }: { hours: HourWait[] }) {
  const [first, last] = activeHourRange(hours.map((h) => h.seated));
  const data = hours.slice(first, last + 1).map((h) => ({ label: h.label.replace(" ", ""), avgWait: h.avgWait ?? 0 }));

  return (
    <BarChart
      data={data}
      responsive
      style={{ width: "100%", height: 260 }}
      margin={{ top: 8, right: 4, bottom: 0, left: -12 }}
      accessibilityLayer
    >
      <CartesianGrid vertical={false} strokeOpacity={0.3} />
      <XAxis dataKey="label" tickLine={false} interval="preserveStartEnd" fontSize={12} />
      <YAxis tickLine={false} axisLine={false} fontSize={12} allowDecimals={false} unit="m" />
      <Tooltip
        cursor={{ fillOpacity: 0.08 }}
        formatter={(value) => [`${value} min`, "Avg wait"]}
        contentStyle={{ borderRadius: 8, fontSize: 14 }}
      />
      <Bar dataKey="avgWait" fill={ACCENT} radius={[4, 4, 0, 0]} />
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
        className="grid gap-0.5 text-[10px] sm:gap-1 sm:text-xs"
        style={{ gridTemplateColumns: `2.25rem repeat(${hours.length}, minmax(0, 1fr))` }}
        role="table"
        aria-label="Parties by day and hour"
      >
        <span />
        {hours.map((hour) => (
          <span key={hour} className="text-center text-muted-foreground" role="columnheader">
            {/* Every other label so they fit on a phone. */}
            {(hour - first) % 2 === 0 ? hourLabel(hour).replace(" ", "").replace("M", "").toLowerCase() : ""}
          </span>
        ))}
        {grid.map((row, day) => (
          <div key={day} className="contents" role="row">
            <span className="self-center font-medium text-muted-foreground" role="rowheader">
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
                  className={cn("aspect-square rounded-sm sm:rounded", count === 0 && "bg-muted")}
                  style={count > 0 ? { backgroundColor: ACCENT, opacity: 0.15 + 0.85 * (count / max) } : undefined}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-xs text-muted-foreground">
        <span>Fewer</span>
        {[0.15, 0.4, 0.7, 1].map((o) => (
          <span key={o} className="size-3 rounded-sm" style={{ backgroundColor: ACCENT, opacity: o }} />
        ))}
        <span>More parties</span>
      </div>
    </div>
  );
}
