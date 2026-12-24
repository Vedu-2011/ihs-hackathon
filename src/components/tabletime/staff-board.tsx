"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { usePolling, useReconnecting } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem } from "@/lib/client-api";
import { formatWaited } from "@/lib/party";
import { ACCESS, type Role } from "@/lib/roles";
import type { TableView } from "@/lib/tables";
import { ConfirmDialog } from "./confirm-dialog";
import { HostGate, pinHeaders, SignedInAs } from "./host-gate";
import { ReconnectingPill } from "./reconnecting-pill";

const POLL_MS = 2000;
const ERROR_MS = 6000;

type StaffAction = "guests-left" | "clean";

// Busser screen: every table as a big tile. Occupied → "Guests left?" → cleaning;
// cleaning → "Mark clean" → available. Made for a phone in one hand.
export function StaffBoard({ slug, restaurantName }: { slug: string; restaurantName: string }) {
  return (
    <HostGate slug={slug} restaurantName={restaurantName} area="Staff" access={ACCESS.staff}>
      {(pin, role, signOut) => <Board slug={slug} restaurantName={restaurantName} pin={pin} role={role} onLock={signOut} />}
    </HostGate>
  );
}

function Board({
  slug,
  restaurantName,
  pin,
  role,
  onLock,
}: {
  slug: string;
  restaurantName: string;
  pin: string;
  role: Role;
  onLock: (message: string | null) => void;
}) {
  const [tables, setTables] = useState<TableView[] | null>(null);
  const [now, setNow] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<TableView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { reconnecting, report } = useReconnecting();

  // Next.js keeps hidden pages alive: close the dialog when the busser leaves the page.
  useLayoutEffect(() => {
    return () => setConfirming(null);
  }, []);

  async function refresh() {
    const result = await apiRequest<{ tables: TableView[] }>(`/api/r/${slug}/tables`, { headers: pinHeaders(pin) });
    setNow(Date.now());
    report(!isConnectionProblem(result));
    if (result.ok) setTables(result.data.tables);
    else if (result.status === 401) onLock("Your PIN is no longer valid. Please enter it again.");
    else if (result.status === 403) onLock(result.error);
  }

  usePolling(refresh, POLL_MS);

  function showError(message: string) {
    setError(message);
    if (errorTimer.current) clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => setError(null), ERROR_MS);
  }

  async function run(table: TableView, action: StaffAction) {
    setPending(table.id);
    const result = await apiRequest(`/api/r/${slug}/tables/${table.id}`, {
      method: "POST",
      headers: { ...pinHeaders(pin), "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (!result.ok) showError(result.error);
    await refresh();
    setPending(null);
    setConfirming(null);
  }

  // Named at the top, because on a phone the tile itself can be below the first view.
  const toClean = tables?.filter((t) => t.status === "cleaning").map((t) => t.number) ?? [];

  return (
    <main className="flex w-full flex-1 flex-col">
      <header className="bg-navy">
        <div className="mx-auto flex w-full max-w-3xl items-end justify-between gap-4 px-4 pt-5 pb-6 sm:px-6">
          <div>
            <h1 className="text-3xl leading-tight font-extrabold text-surface">{restaurantName}</h1>
            {tables && (
              <p className="mt-1 text-lg font-semibold text-surface">
                {toClean.length === 0 ? "Nothing to clean" : `Clean ${toClean.length === 1 ? "table" : "tables"} ${toClean.join(", ")}`}
              </p>
            )}
            <SignedInAs role={role} onSwitch={() => onLock(null)} />
          </div>
          {role !== "staff" && (
            <Link href={`/host/${slug}`} className="shrink-0 text-sm font-semibold text-sky transition-colors duration-150 hover:text-surface">
              Host stand
            </Link>
          )}
        </div>
      </header>

      <div id="content" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 outline-none sm:px-6">
        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-alert-tint px-3 py-2 text-sm text-alert">
            {error}
          </p>
        )}
        <section aria-label="Tables" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tables === null
            ? Array.from({ length: 6 }, (_, i) => <div key={i} className="h-36 rounded-2xl motion-safe:animate-pulse bg-sand-deep" />)
            : tables.map((table) => (
                <StaffTile
                  key={table.id}
                  table={table}
                  now={now}
                  busy={pending === table.id}
                  onGuestsLeft={() => setConfirming(table)}
                  onClean={() => run(table, "clean")}
                />
              ))}
        </section>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        title="Guests left?"
        message={confirming ? `Table ${confirming.number} goes to cleaning.` : ""}
        confirmLabel="Yes, guests left"
        cancelLabel="Not yet"
        busy={pending !== null}
        onConfirm={() => confirming && run(confirming, "guests-left")}
        onCancel={() => setConfirming(null)}
      />
      <ReconnectingPill show={reconnecting} />
    </main>
  );
}

const STATUS_LABEL = { occupied: "Occupied", cleaning: "Needs cleaning", available: "Ready" } as const;

function StaffTile({
  table,
  now,
  busy,
  onGuestsLeft,
  onClean,
}: {
  table: TableView;
  now: number;
  busy: boolean;
  onGuestsLeft: () => void;
  onClean: () => void;
}) {
  const since = now ? formatWaited(table.since, now) : "";
  // The {" "}s keep the words apart for screen readers and voice control; they don't show.
  const heading = (
    <span className="flex items-baseline justify-between gap-2">
      <span className="font-display text-4xl leading-none font-extrabold tabular-nums">{table.number}</span>{" "}
      <span className="text-sm font-semibold">{table.seats} seats</span>
    </span>
  );

  if (table.status === "occupied") {
    const seated = since === "just now" ? "Seated just now" : `for ${since}`;
    // The whole tile is the button: easy to hit with a thumb.
    return (
      <button
        type="button"
        onClick={onGuestsLeft}
        disabled={busy}
        aria-label={`Table ${table.number}, ${table.seats} seats, occupied, ${seated}. Guests left?`}
        className="flex min-h-36 flex-col justify-between gap-2 rounded-2xl bg-sand-deep p-3 text-left text-navy transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-60"
      >
        {heading}{" "}
        <span>
          <span className="font-semibold">{STATUS_LABEL.occupied}</span> <span className="text-sm text-ink">{seated}</span>
        </span>{" "}
        <span className="rounded-lg bg-surface px-3 py-2 text-center font-semibold text-navy">
          {busy ? "Saving…" : "Guests left?"}
        </span>
      </button>
    );
  }

  if (table.status === "cleaning") {
    return (
      <button
        type="button"
        onClick={onClean}
        disabled={busy}
        aria-label={`Table ${table.number}, ${table.seats} seats, needs cleaning. Mark clean`}
        className="flex min-h-36 flex-col justify-between gap-2 rounded-2xl bg-coral p-3 text-left text-navy transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-60"
      >
        {heading}{" "}
        <span className="block font-semibold">{STATUS_LABEL.cleaning}</span>{" "}
        <span className="rounded-lg bg-navy px-3 py-2 text-center font-semibold text-surface">
          {busy ? "Saving…" : "Mark clean"}
        </span>
      </button>
    );
  }

  return (
    <div
      role="group"
      className="flex min-h-36 flex-col justify-between gap-2 rounded-2xl bg-sea-tint p-3 text-navy"
      aria-label={`Table ${table.number}, ${table.seats} seats, ready`}
    >
      {heading}{" "}
      <span>
        <span className="block font-semibold text-sea-deep">{STATUS_LABEL.available}</span>{" "}
        <span className="block text-sm text-ink">
          {table.reservedFor ? `Held for ${table.reservedFor.name}` : "Waiting for the host"}
        </span>
      </span>
    </div>
  );
}
