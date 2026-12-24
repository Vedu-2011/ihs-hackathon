"use client";

import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LIMITS } from "@/lib/restaurant-input";
import { MENU_GROUPS, type MenuGroup } from "@/lib/restaurants";

// `id` = the saved item this row edits (owner settings), so renaming keeps its orders.
export type MenuRow = { key: string; id?: string; name: string; price: string; group: MenuGroup; description?: string };

let rowCounter = 0;
export const newMenuRow = (group: MenuGroup = "Drinks"): MenuRow => ({ key: `row-${++rowCounter}`, name: "", price: "", group });

export const inputClass =
  "h-12 rounded-lg bg-surface inset-shadow-[0_-2px_0_0_var(--muted-ink)] px-3 text-base text-navy outline-none transition-shadow placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring";

// A short list of drinks and starters guests can order while they wait. Used by /start and settings.
export function MenuEditor({ rows, onChange }: { rows: MenuRow[]; onChange: (rows: MenuRow[]) => void }) {
  const update = (key: string, change: Partial<MenuRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && (
        <p className="rounded-xl bg-foam px-4 py-4 text-ink">
          No menu yet. Guests can still join the line; they just won&apos;t see &ldquo;order while you wait.&rdquo;
        </p>
      )}
      {rows.map((row, index) => (
        <div key={row.key} className="flex flex-col gap-2 rounded-xl bg-foam p-3">
          <div className="flex gap-2">
            <input
              aria-label={`Item ${index + 1} name`}
              placeholder="Item name"
              value={row.name}
              maxLength={LIMITS.itemNameMax}
              onChange={(e) => update(row.key, { name: e.target.value })}
              className={cn(inputClass, "min-w-0 flex-1")}
            />
            <button
              type="button"
              onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
              aria-label={`Remove item ${index + 1}`}
              className="flex size-12 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-surface"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="flex gap-2">
            <label className="relative w-28 shrink-0">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-navy">$</span>
              <input
                aria-label={`Item ${index + 1} price`}
                inputMode="decimal"
                placeholder="0.00"
                value={row.price}
                onChange={(e) => update(row.key, { price: e.target.value.replace(/[^\d.]/g, "") })}
                className={cn(inputClass, "w-full pl-7")}
              />
            </label>
            <div className="flex flex-1 gap-1 rounded-lg bg-surface p-1" role="radiogroup" aria-label={`Item ${index + 1} type`}>
              {MENU_GROUPS.map((group) => (
                <button
                  key={group}
                  type="button"
                  role="radio"
                  aria-checked={row.group === group}
                  onClick={() => update(row.key, { group })}
                  className={cn(
                    "flex-1 rounded-md text-sm font-semibold transition-colors",
                    row.group === group ? "bg-navy text-surface" : "text-ink hover:bg-foam",
                  )}
                >
                  {group === "Drinks" ? "Drink" : "Starter"}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}
      {rows.length < LIMITS.menuMax && (
        <button
          type="button"
          onClick={() => onChange([...rows, newMenuRow(rows.at(-1)?.group)])}
          className="flex h-12 items-center justify-center gap-2 rounded-lg bg-sand-deep font-semibold text-navy hover:bg-foam"
        >
          <Plus className="size-5" aria-hidden /> Add an item
        </button>
      )}
    </div>
  );
}

// Rows → what the server expects (empty rows are dropped there too).
export const rowsToMenu = (rows: MenuRow[]) =>
  rows
    .filter((r) => r.name.trim())
    .map((r) => ({ id: r.id, name: r.name, price: Number(r.price), group: r.group, description: r.description }));
