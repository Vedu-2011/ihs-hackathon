"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { usePolling } from "@/hooks/use-polling";
import { apiRequest, postJson } from "@/lib/client-api";
import { formatWaited, type PartyWithPosition } from "@/lib/party";
import { cn } from "@/lib/utils";

type HostAction = "notify" | "seat" | "remove";

const POLL_MS = 2000;

// The page origin is only known in the browser; null while rendering on the server.
const subscribeNever = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(subscribeNever, () => window.location.origin, () => null);

export function HostDashboard({ slug, restaurantName }: { slug: string; restaurantName: string }) {
  const [parties, setParties] = useState<PartyWithPosition[] | null>(null);
  // Updated on every poll so "time waited" stays live.
  const [now, setNow] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Party id → the action currently in flight for it.
  const [pending, setPending] = useState<Record<string, HostAction>>({});

  async function refresh() {
    const result = await apiRequest<{ parties: PartyWithPosition[] }>(`/api/r/${slug}/queue`);
    setNow(Date.now());
    if (result.ok) {
      setParties(result.data.parties);
      setLoadError(null);
    } else {
      setLoadError(result.error);
    }
  }

  usePolling(refresh, POLL_MS);

  async function runAction(partyId: string, action: HostAction) {
    setPending((p) => ({ ...p, [partyId]: action }));
    setActionError(null);
    const result = await postJson(`/api/r/${slug}/parties/${partyId}/${action}`);
    if (!result.ok) setActionError(result.error);
    await refresh();
    setPending((p) => {
      const rest = { ...p };
      delete rest[partyId];
      return rest;
    });
  }

  const origin = useOrigin();
  const joinUrl = origin ? `${origin}/r/${slug}/join` : null;
  const waitingCount = parties?.length ?? 0;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b pb-4">
        <div>
          <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">Host stand</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{restaurantName}</h1>
        </div>
        <p className="text-lg font-semibold tabular-nums" aria-live="polite">
          {parties === null ? "Loading…" : `${waitingCount} ${waitingCount === 1 ? "party" : "parties"} waiting`}
        </p>
      </header>

      {(loadError || actionError) && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {actionError ?? `${loadError} Retrying automatically…`}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px] lg:items-start">
        <section aria-label="Parties in line" className="flex flex-col gap-3">
          {parties === null && !loadError && <ListSkeleton />}
          {parties?.length === 0 && (
            <div className="rounded-xl border border-dashed px-6 py-12 text-center">
              <p className="font-semibold">No one in line yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Guests scan the QR code to join. They&apos;ll show up here within seconds.
              </p>
            </div>
          )}
          {parties?.map((party) => (
            <PartyRow
              key={party.id}
              party={party}
              now={now}
              pending={pending[party.id]}
              onAction={(action) => runAction(party.id, action)}
            />
          ))}
        </section>

        <aside className="flex flex-col items-center gap-3 rounded-xl border bg-card p-5 text-center lg:sticky lg:top-6">
          <p className="font-semibold">Scan to join the line</p>
          <div className="rounded-lg bg-white p-3">
            {joinUrl ? (
              <QRCodeSVG value={joinUrl} size={180} title="QR code to join the line" />
            ) : (
              <div className="size-[180px] animate-pulse rounded bg-muted" />
            )}
          </div>
          <p className="text-sm break-all text-muted-foreground">{joinUrl ?? " "}</p>
        </aside>
      </div>
    </main>
  );
}

function PartyRow({
  party,
  now,
  pending,
  onAction,
}: {
  party: PartyWithPosition;
  now: number;
  pending: HostAction | undefined;
  onAction: (action: HostAction) => void;
}) {
  const busy = pending !== undefined;
  const notified = party.status === "notified";

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center",
        notified && "border-emerald-600/40 bg-emerald-50/50 dark:bg-emerald-950/20",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-lg font-bold tabular-nums">
          {party.position}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-lg font-semibold">{party.name}</p>
            <StatusBadge notified={notified} />
          </div>
          <p className="text-sm text-muted-foreground">
            Party of {party.size} · waited {now ? formatWaited(party.joinedAt, now) : "…"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:flex">
        <Button
          className="h-11 sm:px-4"
          disabled={busy || notified}
          onClick={() => onAction("notify")}
        >
          {pending === "notify" ? "Notifying…" : notified ? "Notified" : "Notify"}
        </Button>
        <Button variant="outline" className="h-11 sm:px-4" disabled={busy} onClick={() => onAction("seat")}>
          {pending === "seat" ? "Seating…" : "Seated"}
        </Button>
        <Button
          variant="destructive"
          className="h-11 sm:px-4"
          disabled={busy}
          onClick={() => onAction("remove")}
        >
          {pending === "remove" ? "Removing…" : "Remove"}
        </Button>
      </div>
    </article>
  );
}

function StatusBadge({ notified }: { notified: boolean }) {
  return notified ? (
    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white">Notified</span>
  ) : (
    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Waiting</span>
  );
}

function ListSkeleton() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
      ))}
    </>
  );
}
