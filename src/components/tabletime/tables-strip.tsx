"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Party } from "@/lib/party";
import { partiesThatFit, type TableSuggestion, type TableView } from "@/lib/tables";
import { cn } from "@/lib/utils";

const STATUS_TEXT = { occupied: "Occupied", cleaning: "Cleaning", available: "Ready" } as const;

// Host view of the floor: one compact tile per table, then a suggestion for every free
// table ("Table 5 (4 seats) is ready → Alex, party of 3") with a one-tap Notify.
export function TablesStrip({
  tables,
  parties,
  suggestions,
  fresh,
  busyPartyIds,
  onPick,
  onNotifyFor,
}: {
  tables: TableView[];
  // Everyone in line (for "Pick someone else").
  parties: Party[];
  suggestions: TableSuggestion[];
  // Tables that just became ready: highlighted for a few seconds.
  fresh: Set<string>;
  busyPartyIds: Set<string>;
  // Host chose someone else for this table ("Pick someone else").
  onPick: (tableId: string, partyId: string) => void;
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

      {suggestions.map((suggestion) => (
        <SuggestionBanner
          key={suggestion.table.id}
          suggestion={suggestion}
          fits={partiesThatFit(suggestion.table, parties)}
          fresh={fresh.has(suggestion.table.id)}
          busyPartyIds={busyPartyIds}
          onPick={(party) => onPick(suggestion.table.id, party.id)}
          onNotifyFor={onNotifyFor}
        />
      ))}
    </section>
  );
}

// "Table 5 (4 seats) is ready → Alex, party of 3" with Notify, plus "Pick someone else": every
// waiting party that fits this table (best fit first, then line order). The host's choice
// replaces the suggestion for this table only, and Notify follows it.
function SuggestionBanner({
  suggestion: { table, party, picked },
  fits,
  fresh,
  busyPartyIds,
  onPick,
  onNotifyFor,
}: {
  suggestion: TableSuggestion;
  fits: Party[];
  fresh: boolean;
  busyPartyIds: Set<string>;
  onPick: (party: Party) => void;
  onNotifyFor: (party: Party, table: TableView) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-3xl bg-sea-tint p-4 2xl:p-5",
        fresh && "shadow-lift motion-safe:animate-preorder-glow",
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-display text-lg font-bold text-navy 2xl:text-2xl">
          Table {table.number} ({table.seats} seats) is ready{" "}
          {party ? (
            <>
              <span aria-hidden>→</span>
              <span className="sr-only">for</span> {party.name}, party of {party.size}
              {picked && <span className="ml-2 font-sans text-sm font-semibold text-ink">(your pick)</span>}
            </>
          ) : (
            <span className="font-sans text-base font-semibold text-ink 2xl:text-lg">
              · No one in line fits — keep for walk-ins
            </span>
          )}
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            variant="outline"
            className="h-11 bg-surface px-4 text-base hover:bg-foam 2xl:h-12"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            Pick someone else
            <ChevronDown className={cn("size-4 transition-transform duration-150", open && "rotate-180")} aria-hidden />
          </Button>
          {party && (
            // Keyed by party: if a poll changes the suggestion mid-click, the click lands on
            // a new button (so nothing happens) instead of notifying a different party.
            <Button
              key={party.id}
              className="h-11 px-5 text-base 2xl:h-12"
              disabled={busyPartyIds.has(party.id)}
              onClick={() => onNotifyFor(party, table)}
            >
              {busyPartyIds.has(party.id) ? "Notifying…" : `Notify ${party.name} for Table ${table.number}`}
            </Button>
          )}
        </div>
      </div>

      {open && (
        <div role="radiogroup" aria-label={`Who gets Table ${table.number}?`} className="flex flex-col gap-2">
          {fits.length === 0 ? (
            <p className="rounded-2xl bg-surface px-4 py-3 text-ink">No one waiting fits Table {table.number} right now.</p>
          ) : (
            fits.map((p) => {
              const checked = p.id === party?.id;
              const empty = table.seats - p.size;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => {
                    onPick(p);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors duration-150",
                    checked ? "bg-surface shadow-soft" : "bg-surface/60 hover:bg-surface",
                  )}
                >
                  <span>
                    <span className="block font-display text-lg font-bold text-navy">{p.name}</span>
                    <span className="block text-sm text-ink">
                      Party of {p.size}
                      {empty > 0 ? ` · ${empty} empty` : " · exact fit"}
                    </span>
                  </span>
                  {checked && <span className="text-sm font-semibold text-sea-deep">Chosen</span>}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
