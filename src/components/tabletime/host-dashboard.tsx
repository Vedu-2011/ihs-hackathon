"use client";

import { QRCodeSVG } from "qrcode.react";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { usePolling } from "@/hooks/use-polling";
import { apiRequest } from "@/lib/client-api";
import { formatRange } from "@/lib/estimate";
import { readHostPin, saveHostPin, subscribeHostPin } from "@/lib/host-session";
import type { LineEntry, TonightStats } from "@/lib/line";
import { formatAgo, formatWaited } from "@/lib/party";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { LoadingBlocks } from "./guest-screen";

type HostAction = "notify" | "seat" | "no-show" | "remove";
type QueueData = { parties: LineEntry[]; stats: TonightStats };

const POLL_MS = 2000;
// Notified parties that haven't come back after this long get a red timer.
const NOTIFIED_WARN_MINUTES = 10;

// The page origin is only known in the browser; null while rendering on the server.
const subscribeNever = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(subscribeNever, () => window.location.origin, () => null);

const pinHeaders = (pin: string) => ({ "x-host-pin": pin });

export function HostDashboard({ slug, restaurantName }: { slug: string; restaurantName: string }) {
  // undefined while rendering on the server (sessionStorage isn't known yet).
  const pin = useSyncExternalStore(subscribeHostPin, () => readHostPin(slug), () => undefined);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  if (pin === undefined) return <LoadingBlocks label="Loading the host stand…" />;

  if (pin === null) {
    return (
      <PinScreen
        slug={slug}
        restaurantName={restaurantName}
        initialError={lockMessage}
        onUnlock={(newPin) => {
          setLockMessage(null);
          saveHostPin(slug, newPin);
        }}
      />
    );
  }

  return (
    <Dashboard
      slug={slug}
      restaurantName={restaurantName}
      pin={pin}
      onLock={(message) => {
        setLockMessage(message);
        saveHostPin(slug, null);
      }}
    />
  );
}

function PinScreen({
  slug,
  restaurantName,
  initialError,
  onUnlock,
}: {
  slug: string;
  restaurantName: string;
  initialError: string | null;
  onUnlock: (pin: string) => void;
}) {
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const pin = value.trim();
    if (!pin) {
      setError("Please enter the host PIN.");
      return;
    }
    setChecking(true);
    setError(null);
    // Checking the PIN = asking for the queue with it.
    const result = await apiRequest(`/api/r/${slug}/queue`, { headers: pinHeaders(pin) });
    setChecking(false);
    if (result.ok) {
      onUnlock(pin);
    } else {
      setError(result.error);
      setValue("");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <p className="text-center text-sm font-medium tracking-wide text-muted-foreground uppercase">
        {restaurantName} · Host stand
      </p>
      <h1 className="mt-2 text-center text-3xl font-bold tracking-tight">Enter host PIN</h1>
      <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4" noValidate>
        <label htmlFor="host-pin" className="sr-only">
          Host PIN
        </label>
        <input
          id="host-pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="••••"
          className="h-14 rounded-lg border border-input bg-background px-3 text-center text-2xl tracking-[0.4em] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={checking} className="h-12 text-base">
          {checking ? "Checking…" : "Unlock"}
        </Button>
      </form>
    </main>
  );
}

function Dashboard({
  slug,
  restaurantName,
  pin,
  onLock,
}: {
  slug: string;
  restaurantName: string;
  pin: string;
  onLock: (message: string | null) => void;
}) {
  const [data, setData] = useState<QueueData | null>(null);
  // Updated on every poll so "time waited" and "notified X min ago" stay live.
  const [now, setNow] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Party id → the action currently in flight for it.
  const [pending, setPending] = useState<Record<string, HostAction>>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function refresh() {
    const result = await apiRequest<QueueData>(`/api/r/${slug}/queue`, { headers: pinHeaders(pin) });
    setNow(Date.now());
    if (result.ok) {
      setData(result.data);
      setLoadError(null);
    } else if (result.status === 401) {
      onLock("Your PIN is no longer valid. Please enter it again.");
    } else {
      setLoadError(result.error);
    }
  }

  usePolling(refresh, POLL_MS);

  // Close the reset dialog if the host navigates away (Next.js keeps hidden pages alive).
  useLayoutEffect(() => {
    return () => setConfirmReset(false);
  }, []);

  async function runAction(partyId: string, action: HostAction) {
    setPending((p) => ({ ...p, [partyId]: action }));
    setActionError(null);
    const result = await apiRequest(`/api/r/${slug}/parties/${partyId}/${action}`, {
      method: "POST",
      headers: pinHeaders(pin),
    });
    if (!result.ok) setActionError(result.error);
    await refresh();
    setPending((p) => {
      const rest = { ...p };
      delete rest[partyId];
      return rest;
    });
  }

  async function resetDemo() {
    setResetting(true);
    setActionError(null);
    const result = await apiRequest(`/api/r/${slug}/reset`, { method: "POST", headers: pinHeaders(pin) });
    if (!result.ok) setActionError(result.error);
    await refresh();
    setResetting(false);
    setConfirmReset(false);
  }

  const origin = useOrigin();
  const joinUrl = origin ? `${origin}/r/${slug}/join` : null;
  const stats = data?.stats;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
      <header className="flex flex-col gap-4 border-b pb-4">
        <div>
          <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">Host stand</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{restaurantName}</h1>
        </div>
        <dl className="grid grid-cols-3 gap-2 sm:gap-4">
          <Stat label="Waiting now" value={stats ? String(stats.waitingNow) : "–"} />
          <Stat
            label="Avg wait tonight"
            value={stats ? (stats.avgWaitMinutes === null ? "–" : `${stats.avgWaitMinutes} min`) : "–"}
          />
          <Stat
            label="Walkaways tonight"
            value={stats ? String(stats.walkaways) : "–"}
            detail={stats && stats.walkaways > 0 ? `≈ $${stats.lostRevenue.toLocaleString("en-US")} lost` : undefined}
            alert={!!stats && stats.walkaways > 0}
          />
        </dl>
      </header>

      {(loadError || actionError) && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {actionError ?? `${loadError} Retrying automatically…`}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px] lg:items-start">
        <section aria-label="Parties in line" className="flex flex-col gap-3">
          {data === null && !loadError && <ListSkeleton />}
          {data?.parties.length === 0 && (
            <div className="rounded-xl border border-dashed px-6 py-12 text-center">
              <p className="font-semibold">No one in line yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Guests scan the QR code to join. They&apos;ll show up here within seconds.
              </p>
            </div>
          )}
          {data?.parties.map((party) => (
            <PartyRow
              key={party.id}
              party={party}
              now={now}
              pending={pending[party.id]}
              onAction={(action) => runAction(party.id, action)}
            />
          ))}
        </section>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-5 text-center">
            <p className="font-semibold">Scan to join the line</p>
            <div className="rounded-lg bg-white p-3">
              {joinUrl ? (
                <QRCodeSVG value={joinUrl} size={180} title="QR code to join the line" />
              ) : (
                <div className="size-[180px] animate-pulse rounded bg-muted" />
              )}
            </div>
            <p className="text-sm break-all text-muted-foreground">{joinUrl ?? " "}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="h-10 flex-1" onClick={() => setConfirmReset(true)}>
              Reset demo
            </Button>
            <Button variant="ghost" className="h-10 flex-1" onClick={() => onLock(null)}>
              Lock
            </Button>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the demo?"
        message="This deletes every party for this restaurant, including tonight's stats. It can't be undone."
        confirmLabel="Yes, reset"
        busy={resetting}
        onConfirm={resetDemo}
        onCancel={() => setConfirmReset(false)}
      />
    </main>
  );
}

function Stat({
  label,
  value,
  detail,
  alert = false,
}: {
  label: string;
  value: string;
  detail?: string;
  alert?: boolean;
}) {
  return (
    <div className="rounded-xl border bg-card px-3 py-2 sm:px-4 sm:py-3">
      <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
      <dd className={cn("text-xl font-bold tabular-nums sm:text-2xl", alert && "text-destructive")}>{value}</dd>
      {detail && <dd className="text-xs font-medium text-destructive sm:text-sm">{detail}</dd>}
    </div>
  );
}

function PartyRow({
  party,
  now,
  pending,
  onAction,
}: {
  party: LineEntry;
  now: number;
  pending: HostAction | undefined;
  onAction: (action: HostAction) => void;
}) {
  const busy = pending !== undefined;
  const notified = party.status === "notified";
  const notifiedMinutes =
    notified && party.notifiedAt && now ? (now - new Date(party.notifiedAt).getTime()) / 60000 : 0;
  const overdue = notifiedMinutes >= NOTIFIED_WARN_MINUTES;

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center",
        notified && !overdue && "border-emerald-600/40 bg-emerald-50/50 dark:bg-emerald-950/20",
        overdue && "border-destructive/50 bg-destructive/5",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-lg font-bold tabular-nums">
          {party.position}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-lg font-semibold">{party.name}</p>
            {notified ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium text-white tabular-nums",
                  overdue ? "bg-destructive" : "bg-emerald-600",
                )}
              >
                Notified {party.notifiedAt && now ? formatAgo(party.notifiedAt, now) : "just now"}
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                Waiting
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Party of {party.size} · waited {now ? formatWaited(party.joinedAt, now) : "…"}
            {!notified && <> · {formatRange(party.estimate)}</>}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:flex">
        {notified ? (
          <Button variant="outline" className="h-11 sm:px-4" disabled={busy} onClick={() => onAction("seat")}>
            {pending === "seat" ? "Seating…" : "Seated"}
          </Button>
        ) : (
          <Button className="h-11 sm:px-4" disabled={busy} onClick={() => onAction("notify")}>
            {pending === "notify" ? "Notifying…" : "Notify"}
          </Button>
        )}
        {notified ? (
          <Button
            variant="destructive"
            className="h-11 sm:px-4"
            disabled={busy}
            onClick={() => onAction("no-show")}
          >
            {pending === "no-show" ? "Saving…" : "No-show"}
          </Button>
        ) : (
          <Button variant="outline" className="h-11 sm:px-4" disabled={busy} onClick={() => onAction("seat")}>
            {pending === "seat" ? "Seating…" : "Seated"}
          </Button>
        )}
        <Button variant="ghost" className="h-11 sm:px-4" disabled={busy} onClick={() => onAction("remove")}>
          {pending === "remove" ? "Removing…" : "Remove"}
        </Button>
      </div>
    </article>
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
