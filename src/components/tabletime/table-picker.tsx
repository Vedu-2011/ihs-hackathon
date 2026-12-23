"use client";

import { Check } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import type { TableView } from "@/lib/tables";
import { cn } from "@/lib/utils";

// "none" = No table / bar seating.
export type TableChoice = string | "none";

// Host's "Which table?" dialog for a party with no table yet (plain Notify or Seated).
// Free tables that fit, best fit first and pre-selected, plus "No table / bar seating".
export function TablePicker({
  open,
  partyName,
  partySize,
  actionLabel,
  options,
  selected,
  busy,
  onSelect,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  partyName: string;
  partySize: number;
  actionLabel: string; // "Notify" | "Seat"
  options: TableView[];
  selected: TableChoice;
  busy: boolean;
  onSelect: (choice: TableChoice) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const chosen = options.find((t) => t.id === selected);
  const confirmText = busy
    ? "Saving…"
    : chosen
      ? `${actionLabel} ${partyName} at table ${chosen.number}`
      : `${actionLabel} ${partyName} without a table`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/60 p-4 animate-in fade-in duration-150 sm:items-center"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="table-picker-title"
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl bg-surface p-6 shadow-lift animate-in fade-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="table-picker-title" className="text-2xl font-bold">
          Which table?
        </h2>
        <p className="mt-1 text-muted-foreground">
          {partyName}, party of {partySize}
          {options.length === 0 && ". No free table fits right now."}
        </p>

        <div role="radiogroup" aria-label="Table" className="mt-5 flex flex-col gap-2 overflow-y-auto">
          {options.map((t, i) => (
            <Choice
              key={t.id}
              checked={selected === t.id}
              onSelect={() => onSelect(t.id)}
              title={`Table ${t.number}`}
              detail={`${t.seats} seats${t.seats - partySize > 0 ? `, ${t.seats - partySize} empty` : ""}${i === 0 ? ", best fit" : ""}`}
            />
          ))}
          <Choice
            checked={selected === "none"}
            onSelect={() => onSelect("none")}
            title="No table / bar seating"
            detail="Seat them without assigning a table"
          />
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="h-12 text-base sm:h-11" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button className="h-12 text-base sm:h-11" disabled={busy} onClick={onConfirm} autoFocus>
            {confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Choice({
  checked,
  onSelect,
  title,
  detail,
}: {
  checked: boolean;
  onSelect: () => void;
  title: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        "flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition-colors duration-150",
        checked ? "bg-sea-tint" : "bg-foam hover:bg-sea-tint/60",
      )}
    >
      <span>
        <span className="block font-display text-lg font-bold text-navy">{title}</span>
        <span className="block text-sm text-ink">{detail}</span>
      </span>
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full",
          checked ? "bg-sea-deep text-surface" : "bg-surface",
        )}
        aria-hidden
      >
        {checked && <Check className="size-4" />}
      </span>
    </button>
  );
}
