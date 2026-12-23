"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import type { Party } from "@/lib/party";
import type { TableView } from "@/lib/tables";

// After a waiting party is put on a table: are they standing here, or do they need to be called?
// Telling a guest their table is ready can't be taken back, so a drop alone never does it.
export function DropDialog({
  party,
  table,
  busy,
  onChoose,
  onCancel,
}: {
  party: Party | undefined;
  table: TableView | undefined;
  busy: boolean;
  onChoose: (action: "seat" | "notify") => void;
  onCancel: () => void;
}) {
  const open = party !== undefined && table !== undefined;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;
  const empty = table.seats - party.size;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/60 p-4 animate-in fade-in duration-150 sm:items-center"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drop-title"
        aria-describedby="drop-detail"
        className="flex w-full max-w-sm flex-col rounded-3xl bg-surface p-6 shadow-lift animate-in fade-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="drop-title" className="text-2xl font-bold">
          {party.name} at Table {table.number}
        </h2>
        <p id="drop-detail" className="mt-1 text-muted-foreground">
          Party of {party.size}, {table.seats} seats
          {empty > 0 ? ` (${empty} left empty)` : " (exact fit)"}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="sea" className="h-12 text-base" disabled={busy} onClick={() => onChoose("seat")} autoFocus>
            Seat them now
          </Button>
          <Button className="h-12 text-base" disabled={busy} onClick={() => onChoose("notify")}>
            Tell them it&apos;s ready and hold it
          </Button>
          <Button variant="outline" className="h-12 text-base" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
