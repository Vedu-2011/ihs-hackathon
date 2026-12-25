"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_PARTY_SIZE, NAME_MAX_UNITS, validateJoin } from "@/lib/party";
import { cn } from "@/lib/utils";

const SIZES = Array.from({ length: MAX_PARTY_SIZE }, (_, i) => i + 1);

export type WalkIn = { name: string; size: number; seatNow: boolean };

// Host's "Add walk-in": a party standing at the stand (no phone). Name, size and
// "Seat now" (opens "Which table?" right after adding them).
export function WalkInDialog({
  open,
  busy,
  error,
  onAdd,
  onCancel,
}: {
  open: boolean;
  busy: boolean;
  // Error from the server (shown under the form).
  error: string | null;
  onAdd: (walkIn: WalkIn) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [size, setSize] = useState(2);
  const [seatNow, setSeatNow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // The box stays mounted while closed. "Seat now" is for one party, so it never carries over to the next.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSeatNow(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const check = validateJoin(name, size);
    setProblem(check);
    if (!check) onAdd({ name: name.trim(), size, seatNow });
  }

  const message = problem ?? error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/60 p-4 motion-safe:animate-fade-in sm:items-center"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="walk-in-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-surface p-6 shadow-lift motion-safe:animate-fade-in"
      >
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          <div>
            <h2 id="walk-in-title" className="text-2xl font-bold">
              Add walk-in
            </h2>
            <p className="mt-1 text-muted-foreground">A party at the stand without a phone.</p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="walk-in-name" className="font-semibold text-navy">
              Name
            </label>
            <input
              id="walk-in-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={NAME_MAX_UNITS}
              autoComplete="off"
              autoFocus
              placeholder="e.g. Jordan"
              className="h-12 rounded-lg bg-foam inset-shadow-[0_-2px_0_0_var(--muted-ink)] px-4 text-base text-navy outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring"
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-semibold text-navy">Party size</legend>
            <div className="grid grid-cols-4 gap-2">
              {SIZES.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`Party of ${n}`}
                  aria-pressed={size === n}
                  onClick={() => setSize(n)}
                  className={cn(
                    "flex h-13 min-w-0 items-center justify-center rounded-lg font-display text-xl font-bold transition-colors duration-150 ease-out active:opacity-80",
                    size === n ? "bg-coral text-navy" : "bg-foam text-navy hover:bg-sea-tint",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-foam px-4 py-3">
            <span>
              <span className="block font-semibold text-navy">Seat now</span>
              <span className="block text-sm text-muted-foreground">Pick a table right away instead of waiting in line</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={seatNow}
              aria-label="Seat now"
              onClick={() => setSeatNow(!seatNow)}
              className={cn(
                "relative h-8 w-14 shrink-0 rounded-full transition-colors duration-150",
                seatNow ? "bg-sea-deep" : "bg-muted-foreground/40",
              )}
            >
              <span
                className={cn(
                  "absolute top-1 left-1 size-6 rounded-full bg-surface shadow-soft",
                  seatNow && "translate-x-6",
                )}
              />
            </button>
          </label>

          {message && (
            <p role="alert" className="rounded-xl bg-alert-tint px-3 py-2 text-sm text-alert">
              {message}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-12 text-base sm:h-11" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" className="h-12 text-base sm:h-11" disabled={busy}>
              {busy ? "Adding…" : seatNow ? "Add and pick a table" : "Add to the line"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
