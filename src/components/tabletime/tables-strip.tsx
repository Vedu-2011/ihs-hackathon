"use client";

import { Button } from "@/components/ui/button";
import type { Party } from "@/lib/party";
import type { TableSuggestion, TableView } from "@/lib/tables";
import { cn } from "@/lib/utils";

const STATUS_TEXT = { occupied: "Occupied", cleaning: "Cleaning", available: "Ready" } as const;

// Host view of the floor: one compact tile per table, then a suggestion for every free
// table ("Table 5 (4 seats) is ready → Alex, party of 3") with a one-tap Notify.
export function TablesStrip({
  tables,
  suggestions,
  fresh,
  busyPartyIds,
  onNotifyFor,
}: {
  tables: TableView[];
  suggestions: TableSuggestion[];
  // Tables that just became ready: highlighted for a few seconds.
  fresh: Set<string>;
  busyPartyIds: Set<string>;
  onNotifyFor: (party: Party, table: TableView) => void;
}) {
  return (
    <section aria-label="Tables" className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {tables.map((t) => (
          <div
            key={t.id}
            className={cn(
              "flex min-w-21 flex-col rounded-2xl px-3 py-2 transition-[background-color,box-shadow] duration-200 2xl:min-w-28 2xl:px-4 2xl:py-3",
              t.status === "occupied" && "bg-navy text-surface",
              t.status === "cleaning" && "bg-coral-tint text-navy",
              t.status === "available" && "bg-sea-tint text-navy shadow-soft",
              fresh.has(t.id) && "shadow-lift motion-safe:animate-preorder-glow",
            )}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-extrabold 2xl:text-2xl">{t.number}</span>
              <span className={cn("text-xs 2xl:text-sm", t.status === "occupied" ? "text-sky" : "text-ink")}>
                {t.seats} seats
              </span>
            </span>
            <span
              className={cn(
                "text-xs font-semibold 2xl:text-sm",
                t.status === "available" && "text-sea-deep",
                t.status === "cleaning" && "text-coral-deep",
              )}
            >
              {t.reservedFor ? `Held: ${t.reservedFor.name}` : STATUS_TEXT[t.status]}
            </span>
          </div>
        ))}
      </div>

      {suggestions.map(({ table, party }) => (
        <div
          key={table.id}
          className={cn(
            "flex flex-col gap-3 rounded-3xl bg-sea-tint p-4 sm:flex-row sm:items-center sm:justify-between 2xl:p-5",
            fresh.has(table.id) && "shadow-lift motion-safe:animate-preorder-glow",
          )}
        >
          <p className="font-display text-lg font-bold text-navy 2xl:text-2xl">
            Table {table.number} ({table.seats} seats) is ready{" "}
            {party ? (
              <>
                <span aria-hidden>→</span>
                <span className="sr-only">for</span> {party.name}, party of {party.size}
              </>
            ) : (
              <span className="font-sans text-base font-semibold text-ink 2xl:text-lg">
                · No one in line fits — keep for walk-ins
              </span>
            )}
          </p>
          {party && (
            <Button
              className="h-11 shrink-0 px-5 text-base 2xl:h-12"
              disabled={busyPartyIds.has(party.id)}
              onClick={() => onNotifyFor(party, table)}
            >
              {busyPartyIds.has(party.id) ? "Notifying…" : `Notify ${party.name} for Table ${table.number}`}
            </Button>
          )}
        </div>
      ))}
    </section>
  );
}
