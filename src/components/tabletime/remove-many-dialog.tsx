"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatWaited, type Party } from "@/lib/party";

const RECENT_MINUTES = 15;

// For a line somebody filled with made-up parties: the newest ones first, tick the ones to take out.
// Only parties that joined by phone and are still waiting; nothing is ticked until the host does it.
export function RemoveManyDialog({
  parties,
  now,
  busy,
  onRemove,
  onCancel,
}: {
  parties: Party[];
  now: number;
  busy: boolean;
  onRemove: (ids: string[]) => void;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  const newestFirst = [...parties].sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
  const recent = newestFirst.filter((p) => now - Date.parse(p.joinedAt) < RECENT_MINUTES * 60_000);
  // Someone who was called or left while this box was open is no longer in the list, so never sent.
  const chosen = newestFirst.filter((p) => picked.has(p.id)).map((p) => p.id);

  function toggle(id: string) {
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/60 p-4 motion-safe:animate-fade-in sm:items-center"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-many-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-md flex-col gap-4 rounded-2xl bg-surface p-6 shadow-lift motion-safe:animate-fade-in"
      >
        <div>
          <h2 id="remove-many-title" className="text-2xl font-bold">Remove several parties</h2>
          <p className="mt-1 text-muted-foreground">
            For made-up names. Untick anyone you know is here: they lose their place, and it can&apos;t be undone.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button autoFocus variant="secondary" className="h-11" disabled={busy || recent.length === 0} onClick={() => setPicked(new Set(recent.map((p) => p.id)))}>
            Tick the last {RECENT_MINUTES} minutes ({recent.length})
          </Button>
          <Button variant="ghost" className="h-11" disabled={busy || chosen.length === 0} onClick={() => setPicked(new Set())}>
            Untick all
          </Button>
        </div>
        <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {newestFirst.map((party) => (
            <li key={party.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg bg-foam px-4 py-2">
                <input
                  type="checkbox"
                  checked={picked.has(party.id)}
                  disabled={busy}
                  onChange={() => toggle(party.id)}
                  className="size-5 shrink-0 accent-coral"
                />
                <span className="min-w-0 flex-1 truncate font-semibold text-navy">{party.name}</span>
                <span className="shrink-0 text-sm text-ink tabular-nums">
                  {party.size} {party.size === 1 ? "guest" : "guests"}, {formatWaited(party.joinedAt, now)}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="h-12 text-base sm:h-11" disabled={busy} onClick={onCancel}>
            Keep everyone
          </Button>
          <Button variant="destructive" className="h-12 text-base sm:h-11" disabled={busy || chosen.length === 0} onClick={() => onRemove(chosen)}>
            {busy ? "Removing…" : `Remove ${chosen.length} ${chosen.length === 1 ? "party" : "parties"}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
