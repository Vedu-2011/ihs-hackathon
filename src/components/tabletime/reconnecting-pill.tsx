"use client";

import { LoaderCircle } from "lucide-react";

// Small, non-blocking notice shown after several polls in a row have failed.
// The page keeps showing its last known data underneath.
export function ReconnectingPill({ show, label = "Reconnecting…" }: { show: boolean; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {show && (
        <p className="flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-medium text-surface shadow-lift animate-in fade-in slide-in-from-bottom-2">
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
          {label}
        </p>
      )}
    </div>
  );
}
