"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePolling, useReconnecting } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem } from "@/lib/client-api";
import { formatRange } from "@/lib/estimate";
import type { LineEntry, TonightStats } from "@/lib/line";
import { formatAgo, formatWaited } from "@/lib/party";
import { formatPrice, preorderToastText, type PreorderSummary } from "@/lib/preorder";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { HostGate, pinHeaders } from "./host-gate";
import { ReconnectingPill } from "./reconnecting-pill";

type HostAction = "notify" | "seat" | "no-show" | "remove";
type HostEntry = LineEntry & { order: PreorderSummary };
type QueueData = { parties: HostEntry[]; stats: TonightStats };
type Toast = { id: number; text: string; tone: "order" | "error" };

const POLL_MS = 2000;
// Notified parties that haven't come back after this long get a red timer.
const NOTIFIED_WARN_MINUTES = 10;
// How long a card glows (and its toast stays up) after a new or changed pre-order.
const PREORDER_HIGHLIGHT_MS = 4000;
// Error toasts stay a little longer so there's time to read them.
const ERROR_TOAST_MS = 6000;

// The page origin is only known in the browser; null while rendering on the server.
const subscribeNever = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(subscribeNever, () => window.location.origin, () => null);

export function HostDashboard({ slug, restaurantName }: { slug: string; restaurantName: string }) {
  return (
    <HostGate slug={slug} restaurantName={restaurantName} area="Host stand">
      {(pin, lock) => <Dashboard slug={slug} restaurantName={restaurantName} pin={pin} onLock={lock} />}
    </HostGate>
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
  // A real (non-connection) error loading the line; connection blips show the pill instead.
  const [loadError, setLoadError] = useState<string | null>(null);
  const { reconnecting, report } = useReconnecting();
  // Party id → the action currently in flight for it.
  const [pending, setPending] = useState<Record<string, HostAction>>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmSample, setConfirmSample] = useState(false);
  const [addingSample, setAddingSample] = useState(false);
  // Party ids whose card is glowing because of a new/changed pre-order.
  const [glowing, setGlowing] = useState<Set<string>>(() => new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Party id → newest preorderUpdatedAt seen. null until the first poll, so orders that
  // already existed when the dashboard opened don't all flash at once.
  const seenOrders = useRef<Map<string, string> | null>(null);
  const nextToastId = useRef(0);

  function showToast(text: string, tone: Toast["tone"], durationMs: number) {
    const id = nextToastId.current++;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((toast) => toast.id !== id)), durationMs);
  }

  function highlightPreorder(party: HostEntry, changed: boolean) {
    showToast(preorderToastText(party.name, party.order, changed), "order", PREORDER_HIGHLIGHT_MS);
    setGlowing((g) => new Set(g).add(party.id));
    setTimeout(() => {
      setGlowing((g) => {
        const rest = new Set(g);
        rest.delete(party.id);
        return rest;
      });
    }, PREORDER_HIGHLIGHT_MS);
  }

  // Compares each party's preorderUpdatedAt with the last one seen. ISO timestamps sort
  // as text, so "newer" also ignores a slow, out-of-date poll response arriving late.
  function checkForNewPreorders(parties: HostEntry[]) {
    const firstLoad = seenOrders.current === null;
    const seen = seenOrders.current ?? new Map<string, string>();
    for (const party of parties) {
      const stamp = party.preorderUpdatedAt;
      if (!stamp) continue;
      const previous = seen.get(party.id);
      if (previous !== undefined && stamp <= previous) continue;
      seen.set(party.id, stamp);
      if (!firstLoad) highlightPreorder(party, previous !== undefined);
    }
    seenOrders.current = seen;
  }

  async function refresh() {
    const result = await apiRequest<QueueData>(`/api/r/${slug}/queue`, { headers: pinHeaders(pin) });
    setNow(Date.now());
    const connectionProblem = isConnectionProblem(result);
    report(!connectionProblem);
    if (result.ok) {
      checkForNewPreorders(result.data.parties);
      setData(result.data);
      setLoadError(null);
    } else if (result.status === 401) {
      onLock("Your PIN is no longer valid. Please enter it again.");
    } else if (!connectionProblem) {
      setLoadError(result.error);
    }
  }

  usePolling(refresh, POLL_MS);

  // Close the reset dialog if the host navigates away (Next.js keeps hidden pages alive).
  useLayoutEffect(() => {
    return () => {
      setConfirmReset(false);
      setConfirmSample(false);
    };
  }, []);

  async function runAction(partyId: string, action: HostAction) {
    setPending((p) => ({ ...p, [partyId]: action }));
    const result = await apiRequest(`/api/r/${slug}/parties/${partyId}/${action}`, {
      method: "POST",
      headers: pinHeaders(pin),
    });
    if (!result.ok) showToast(result.error, "error", ERROR_TOAST_MS);
    await refresh();
    setPending((p) => {
      const rest = { ...p };
      delete rest[partyId];
      return rest;
    });
  }

  async function resetDemo() {
    setResetting(true);
    const result = await apiRequest(`/api/r/${slug}/reset`, { method: "POST", headers: pinHeaders(pin) });
    if (!result.ok) showToast(result.error, "error", ERROR_TOAST_MS);
    await refresh();
    setResetting(false);
    setConfirmReset(false);
  }

  // Stage helper: fills the line with 4 realistic waiting parties.
  async function addSampleGuests() {
    setAddingSample(true);
    const result = await apiRequest(`/api/r/${slug}/sample-guests`, { method: "POST", headers: pinHeaders(pin) });
    if (!result.ok) showToast(result.error, "error", ERROR_TOAST_MS);
    await refresh();
    setAddingSample(false);
    setConfirmSample(false);
  }

  const origin = useOrigin();
  const joinUrl = origin ? `${origin}/r/${slug}/join` : null;
  const stats = data?.stats;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10 2xl:max-w-[1600px]">
      <header className="flex flex-col gap-4 border-b pb-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">Host stand</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl 2xl:text-4xl">{restaurantName}</h1>
          </div>
          <Link href={`/insights/${slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-10 shrink-0")}>
            Insights →
          </Link>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-4">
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
          <Stat label="Pre-orders tonight" value={stats ? formatPrice(stats.preorderRevenue) : "–"} />
        </dl>
      </header>

      {loadError && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {loadError} Retrying automatically…
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px] lg:items-start 2xl:grid-cols-[1fr_340px]">
        <section aria-label="Parties in line" className="flex flex-col gap-3">
          {data === null && !loadError && <ListSkeleton />}
          {data?.parties.length === 0 && (
            <div className="rounded-xl border border-dashed px-6 py-12 text-center">
              <p className="text-lg font-semibold">No one waiting — share the QR code to start the line</p>
              <p className="mt-1 text-muted-foreground">
                Guests scan it to join from their phone. They&apos;ll show up here within seconds.
              </p>
            </div>
          )}
          {data?.parties.map((party) => (
            <PartyRow
              key={party.id}
              party={party}
              now={now}
              glowing={glowing.has(party.id)}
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
          <Button variant="outline" className="h-10" onClick={() => setConfirmSample(true)}>
            Add sample guests
          </Button>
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
      <ConfirmDialog
        open={confirmSample}
        title="Add 4 sample guests?"
        message="Adds 4 made-up waiting parties (one with a pre-order) so the line looks busy. Reset demo removes them."
        confirmLabel={addingSample ? "Adding…" : "Yes, add them"}
        busy={addingSample}
        onConfirm={addSampleGuests}
        onCancel={() => setConfirmSample(false)}
      />

      {/* Big enough to read from across the room on a projector. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className={cn(
              "rounded-2xl px-6 py-4 text-center text-lg font-semibold text-white shadow-2xl animate-in fade-in slide-in-from-top-4 sm:text-2xl",
              toast.tone === "order" ? "bg-emerald-700" : "bg-destructive",
            )}
          >
            {toast.text}
          </p>
        ))}
      </div>
      <ReconnectingPill show={reconnecting} />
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
    <div className="rounded-xl border bg-card px-3 py-2 sm:px-4 sm:py-3 2xl:px-5 2xl:py-4">
      <dt className="text-xs text-muted-foreground sm:text-sm 2xl:text-base">{label}</dt>
      <dd className={cn("text-xl font-bold tabular-nums sm:text-2xl 2xl:text-4xl", alert && "text-destructive")}>{value}</dd>
      {detail && <dd className="text-xs font-medium text-destructive sm:text-sm 2xl:text-base">{detail}</dd>}
    </div>
  );
}

function PartyRow({
  party,
  now,
  glowing,
  pending,
  onAction,
}: {
  party: HostEntry;
  now: number;
  glowing: boolean;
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
        "flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center 2xl:p-5",
        notified && !overdue && "border-emerald-600/40 bg-emerald-50/50 dark:bg-emerald-950/20",
        overdue && "border-destructive/50 bg-destructive/5",
        // Outline, not ring: ring is a box-shadow, which the glow animation would overwrite.
        glowing && "outline-4 outline-emerald-500 motion-safe:animate-preorder-glow",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-lg font-bold tabular-nums 2xl:size-12 2xl:text-xl">
          {party.position}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-lg font-semibold 2xl:text-2xl">{party.name}</p>
            {notified ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium text-white tabular-nums",
                  overdue ? "bg-destructive" : "bg-emerald-700",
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
          <p className="text-sm text-muted-foreground 2xl:text-lg">
            Party of {party.size} · waited {now ? formatWaited(party.joinedAt, now) : "…"}
            {!notified && <> · {formatRange(party.estimate)}</>}
          </p>
          {party.order.lines.length > 0 && (
            <p className={cn("mt-1.5 text-sm 2xl:text-lg", glowing && "font-medium")}>
              <span className="mr-1.5 rounded bg-emerald-700 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                Pre-order {formatPrice(party.order.total)}
              </span>
              {party.order.lines.map((line) => `${line.qty}× ${line.name}`).join(" · ")}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:flex">
        {notified ? (
          <Button variant="outline" className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base" disabled={busy} onClick={() => onAction("seat")}>
            {pending === "seat" ? "Seating…" : "Seated"}
          </Button>
        ) : (
          <Button className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base" disabled={busy} onClick={() => onAction("notify")}>
            {pending === "notify" ? "Notifying…" : "Notify"}
          </Button>
        )}
        {notified ? (
          <Button
            variant="destructive"
            className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base"
            disabled={busy}
            onClick={() => onAction("no-show")}
          >
            {pending === "no-show" ? "Saving…" : "No-show"}
          </Button>
        ) : (
          <Button variant="outline" className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base" disabled={busy} onClick={() => onAction("seat")}>
            {pending === "seat" ? "Seating…" : "Seated"}
          </Button>
        )}
        <Button variant="ghost" className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base" disabled={busy} onClick={() => onAction("remove")}>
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
