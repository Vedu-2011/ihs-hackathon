"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePolling, useReconnecting } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem } from "@/lib/client-api";
import { formatMinutes, formatRange } from "@/lib/estimate";
import type { FloorLayout, Places } from "@/lib/floor";
import type { TonightStats } from "@/lib/line";
import type { LineEntry } from "@/lib/wait";
import { formatAgo, formatWaited, type Party } from "@/lib/party";
import { ACCESS, type Role } from "@/lib/roles";
import { minutesUntil } from "@/lib/food";
import { formatPrice, preorderToastText, type PreorderSummary } from "@/lib/preorder";
import { tableOptionsFor, tableSuggestions, withPick, type TablePicks, type TableView } from "@/lib/tables";
import { newTryId } from "@/lib/try-id";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import type { SaveRoomResult } from "./floor-editor";
import { FloorMap } from "./floor-map";
import { HostGate, pinHeaders, SignedInAs } from "./host-gate";
import { ReconnectingPill } from "./reconnecting-pill";
import { TablePicker, type TableChoice } from "./table-picker";
import { LinkText } from "./link-text";
import { RemoveManyDialog } from "./remove-many-dialog";
import { TableSuggestions } from "./table-suggestions";
import { WalkInDialog, type WalkIn } from "./walk-in-dialog";

type HostAction = "notify" | "seat" | "no-show" | "remove";
type HostEntry = LineEntry & { order: PreorderSummary };
type QueueData = { parties: HostEntry[]; tables: TableView[]; layout: FloorLayout; stats: TonightStats };
type Toast = { id: number; text: string; tone: "order" | "error" };

const POLL_MS = 2000;
// From this many phone guests waiting, the host can take several out at once.
const MANY_PARTIES = 8;
const REMOVE_AT_ONCE = 100;
// Notified parties that haven't come back after this long get a red timer.
const NOTIFIED_WARN_MINUTES = 10;
// How long a card is ringed (and its toast stays up) after a new or changed pre-order.
const PREORDER_HIGHLIGHT_MS = 4000;
// Error toasts stay a little longer so there's time to read them.
const ERROR_TOAST_MS = 6000;

// A slow poll that started before a room was saved must not put the old room back on screen.
const withNewestRoom = (next: QueueData, shown: FloorLayout | undefined): QueueData =>
  shown && shown.version > next.layout.version ? { ...next, layout: shown } : next;

// The page origin is only known in the browser; null while rendering on the server.
const subscribeNever = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(subscribeNever, () => window.location.origin, () => null);

// `isDemo`: "Add sample guests" and "Reset demo" exist only on the demo restaurant.
export function HostDashboard({ slug, restaurantName, isDemo }: { slug: string; restaurantName: string; isDemo: boolean }) {
  return (
    <HostGate slug={slug} restaurantName={restaurantName} area="Host stand" access={ACCESS.host}>
      {(pin, role, signOut) => (
        <Dashboard slug={slug} restaurantName={restaurantName} isDemo={isDemo} pin={pin} role={role} onLock={signOut} />
      )}
    </HostGate>
  );
}

// After a lost answer, a box closed longer ago than this is about somebody new. An open box stays one try.
const SAME_WALK_IN_MS = 2 * 60_000;

function Dashboard({
  slug,
  restaurantName,
  isDemo,
  pin,
  role,
  onLock,
}: {
  slug: string;
  restaurantName: string;
  isDemo: boolean;
  pin: string;
  role: Role;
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
  // "Which table?" for a party with no table yet (plain Notify with no suggestion, or Seated).
  const [picker, setPicker] = useState<{ partyId: string; action: "notify" | "seat" } | null>(null);
  const [pickedTable, setPickedTable] = useState<TableChoice>("none");
  // "Pick someone else" choices: table id → party id (only used while still valid).
  const [picks, setPicks] = useState<TablePicks>({});
  // "Add walk-in" dialog (a party at the stand with no phone).
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [addingWalkIn, setAddingWalkIn] = useState(false);
  const [walkInError, setWalkInError] = useState<string | null>(null);
  // Same id while the host asks again after a lost answer (also after Cancel), a new one for the next party.
  const walkInTry = useRef<{ id: string; closedAt: number | null } | null>(null);
  // Remove asks first: the guest loses their place and it can't be undone.
  const [removing, setRemoving] = useState<HostEntry | null>(null);
  // "Remove several": for a line filled with made-up parties.
  const [removeManyOpen, setRemoveManyOpen] = useState(false);
  const [removingMany, setRemovingMany] = useState(false);
  // Party ids whose card is ringed because of a new/changed pre-order.
  const [ringed, setRinged] = useState<Set<string>>(() => new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Party id → newest preorderUpdatedAt seen. null until the first poll, so orders that
  // already existed when the dashboard opened don't all flash at once.
  const seenOrders = useRef<Map<string, string> | null>(null);
  // Tables that just became ready (highlighted for a few seconds), and each table's last
  // seen status (null until the first poll, so the starting floor doesn't all light up).
  const [freshTables, setFreshTables] = useState<Set<string>>(() => new Set());
  const lastTableStatus = useRef<Map<string, string> | null>(null);
  const nextToastId = useRef(0);
  // Each look at the line gets a number, so a slow old answer can't replace a newer one.
  const lastLoad = useRef(0);
  const shown = useRef<{ load: number; data: QueueData | null }>({ load: 0, data: null });

  function showToast(text: string, tone: Toast["tone"], durationMs: number) {
    const id = nextToastId.current++;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((toast) => toast.id !== id)), durationMs);
  }

  function highlightPreorder(party: HostEntry, changed: boolean) {
    showToast(preorderToastText(party.name, party.order, changed), "order", PREORDER_HIGHLIGHT_MS);
    setRinged((g) => new Set(g).add(party.id));
    setTimeout(() => {
      setRinged((g) => {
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

  function checkForFreedTables(tables: TableView[]) {
    const previous = lastTableStatus.current;
    lastTableStatus.current = new Map(tables.map((t) => [t.id, t.status]));
    if (previous === null) return;
    for (const t of tables) {
      if (t.status !== "available" || previous.get(t.id) === "available") continue;
      setFreshTables((f) => new Set(f).add(t.id));
      setTimeout(() => {
        setFreshTables((f) => {
          const rest = new Set(f);
          rest.delete(t.id);
          return rest;
        });
      }, PREORDER_HIGHLIGHT_MS);
    }
  }

  // Returns the fresh line (or null), for callers that need it right away.
  async function refresh(): Promise<QueueData | null> {
    const load = ++lastLoad.current;
    const result = await apiRequest<QueueData>(`/api/r/${slug}/queue`, { headers: pinHeaders(pin) });
    // A newer answer is already on screen: this one is out of date.
    if (result.ok && load < shown.current.load) return shown.current.data;
    if (result.ok) shown.current = { load, data: result.data };
    setNow(Date.now());
    const connectionProblem = isConnectionProblem(result);
    report(!connectionProblem);
    if (result.ok) {
      checkForNewPreorders(result.data.parties);
      checkForFreedTables(result.data.tables);
      setData((old) => withNewestRoom(result.data, old?.layout));
      setLoadError(null);
      return result.data;
    } else if (result.status === 401 || result.status === 403) {
      onLock(result.status === 401 ? "Your PIN is no longer valid. Please enter it again." : result.error);
    } else if (!connectionProblem) {
      setLoadError(result.error);
    }
    return null;
  }

  // Adds a walk-in to the back of the line. "Seat now" goes straight to "Which table?".
  async function addWalkIn({ name, size, seatNow }: WalkIn) {
    setAddingWalkIn(true);
    setWalkInError(null);
    const last = walkInTry.current;
    const same = last && (last.closedAt === null || Date.now() - last.closedAt < SAME_WALK_IN_MS);
    walkInTry.current = { id: same ? last.id : newTryId(), closedAt: null };
    const result = await apiRequest<{ party: Party }>(`/api/r/${slug}/walk-ins`, {
      method: "POST",
      headers: { ...pinHeaders(pin), "Content-Type": "application/json" },
      body: JSON.stringify({ name, size, tryId: walkInTry.current.id }),
    });
    if (!result.ok) {
      setWalkInError(result.error);
      setAddingWalkIn(false);
      return;
    }
    walkInTry.current = null;
    const fresh = await refresh();
    setAddingWalkIn(false);
    setWalkInOpen(false);
    if (seatNow && fresh) {
      setPickedTable(tableOptionsFor(size, result.data.party.id, fresh.tables)[0]?.id ?? "none");
      setPicker({ partyId: result.data.party.id, action: "seat" });
    }
  }

  function closeWalkIn() {
    if (walkInTry.current) walkInTry.current.closedAt = Date.now();
    setWalkInOpen(false);
  }

  usePolling(async () => {
    await refresh();
  }, POLL_MS);

  // Close the reset dialog if the host navigates away (Next.js keeps hidden pages alive).
  useLayoutEffect(() => {
    return () => {
      setConfirmReset(false);
      setConfirmSample(false);
      setPicker(null);
      if (walkInTry.current) walkInTry.current.closedAt = Date.now();
      setWalkInOpen(false);
      setRemoving(null);
      setRemoveManyOpen(false);
    };
  }, []);

  // `tableId`: the table for this party (Notify holds it; Seat occupies it).
  async function runAction(partyId: string, action: HostAction, tableId?: string): Promise<boolean> {
    setPending((p) => ({ ...p, [partyId]: action }));
    const result = await apiRequest(`/api/r/${slug}/parties/${partyId}/${action}`, {
      method: "POST",
      headers: tableId ? { ...pinHeaders(pin), "Content-Type": "application/json" } : pinHeaders(pin),
      body: tableId ? JSON.stringify({ tableId }) : undefined,
    });
    if (!result.ok) showToast(result.error, "error", ERROR_TOAST_MS);
    await refresh();
    setPending((p) => {
      const rest = { ...p };
      delete rest[partyId];
      return rest;
    });
    return result.ok;
  }

  async function removeMany(ids: string[]) {
    setRemovingMany(true);
    for (let i = 0; i < ids.length; i += REMOVE_AT_ONCE) {
      const result = await apiRequest(`/api/r/${slug}/remove-parties`, {
        method: "POST",
        headers: { ...pinHeaders(pin), "Content-Type": "application/json" },
        body: JSON.stringify({ ids: ids.slice(i, i + REMOVE_AT_ONCE) }),
      });
      if (!result.ok) {
        showToast(result.error, "error", ERROR_TOAST_MS);
        break;
      }
    }
    await refresh();
    setRemovingMany(false);
    setRemoveManyOpen(false);
  }

  // The host can clear a table too, when nobody is at the staff screen.
  async function markClean(tableId: string) {
    const result = await apiRequest(`/api/r/${slug}/tables/${tableId}`, {
      method: "POST",
      headers: { ...pinHeaders(pin), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clean" }),
    });
    if (!result.ok) showToast(result.error, "error", ERROR_TOAST_MS);
    await refresh();
  }

  // Saves the room map. A conflict means someone else saved first: load theirs, let the host decide.
  async function saveRoom(version: number, places: Places): Promise<SaveRoomResult> {
    const result = await apiRequest<{ layout: FloorLayout }>(`/api/r/${slug}/layout`, {
      method: "POST",
      headers: { ...pinHeaders(pin), "Content-Type": "application/json" },
      body: JSON.stringify({ version, places }),
    });
    if (result.ok) {
      setData((old) => old && withNewestRoom({ ...old, layout: result.data.layout }, old.layout));
      return { ok: true };
    }
    const newest = await refresh();
    return { ok: false, error: result.error, theirs: result.status === 409 && newest ? newest.layout.version : null };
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
  const isOwner = role === "owner";
  const busyPartyIds = new Set(Object.keys(pending));
  const suggestions = data ? tableSuggestions(data.tables, data.parties, picks) : [];

  // Notify / Seated from a party card. A party that already has a table just goes ahead (unless the
  // owner has removed that table since: then the host picks another).
  // Plain Notify uses the party's table suggestion when there is one; otherwise (and for
  // Seated without a table) the host picks in "Which table?", best fit pre-selected.
  function requestAction(party: HostEntry, action: HostAction) {
    if (action === "remove") {
      setRemoving(party);
      return;
    }
    const hasTable = data?.tables.some((t) => t.id === party.tableId);
    if ((action !== "notify" && action !== "seat") || hasTable || !data) {
      void runAction(party.id, action);
      return;
    }
    if (action === "notify") {
      const suggested = suggestions.find((s) => s.party?.id === party.id);
      if (suggested) {
        void runAction(party.id, "notify", suggested.table.id);
        return;
      }
    }
    setPickedTable(tableOptionsFor(party.size, party.id, data.tables)[0]?.id ?? "none");
    setPicker({ partyId: party.id, action });
  }

  // The demo's line is shared by every visitor: there, Reset demo does this job.
  const phoneGuests = isDemo ? [] : (data?.parties.filter((p) => p.status === "waiting" && !p.walkIn) ?? []);

  const pickerParty = picker ? data?.parties.find((p) => p.id === picker.partyId) : undefined;
  const pickerOptions = pickerParty && data ? tableOptionsFor(pickerParty.size, pickerParty.id, data.tables) : [];

  async function confirmPicker() {
    if (!picker) return;
    const tableId = pickedTable === "none" ? undefined : pickedTable;
    await runAction(picker.partyId, picker.action, tableId);
    setPicker(null);
  }

  return (
    <main className="flex w-full flex-1 flex-col">
      {/* Navy top bar: who/where plus tonight's numbers, readable from the back of a room. */}
      <header className="bg-navy">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6 lg:py-5 2xl:max-w-[1600px]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl leading-tight font-extrabold text-surface 2xl:text-4xl">{restaurantName}</h1>
              {isDemo && <p className="text-sm font-semibold text-surface 2xl:text-lg">Sample line at a made-up restaurant.</p>}
              <SignedInAs role={role} onSwitch={() => onLock(null)} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                className="h-11 px-4 text-base"
                onClick={() => {
                  setWalkInError(null);
                  setWalkInOpen(true);
                }}
              >
                Add walk-in
              </Button>
              <Link
                href={`/staff/${slug}`}
                className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-4 text-base text-surface hover:bg-surface/10 hover:text-surface")}
              >
                Staff
              </Link>
              {isOwner && (
                <Link href={`/insights/${slug}`} className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-4 text-base text-surface hover:bg-surface/10 hover:text-surface")}>
                  Insights
                </Link>
              )}
            </div>
          </div>
          <dl className="flex flex-wrap justify-between gap-x-4 gap-y-3 sm:grid sm:grid-cols-4 sm:gap-6">
          <Stat label="Waiting" value={stats ? String(stats.waitingNow) : "–"} />
          <Stat
            label="Avg wait"
            value={stats ? (stats.avgWaitMinutes === null ? "–" : `${stats.avgWaitMinutes} min`) : "–"}
          />
          <Stat
            label="Walkaways"
            value={stats ? String(stats.walkaways) : "–"}
            detail={stats && stats.walkaways > 0 ? `≈ $${stats.lostRevenue.toLocaleString("en-US")} lost` : undefined}
            alert={!!stats && stats.walkaways > 0}
          />
          <Stat label="Pre-orders" value={stats ? formatPrice(stats.preorderRevenue) : "–"} />
          </dl>
        </div>
      </header>

      <div id="content" tabIndex={-1} className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 outline-none sm:px-6 lg:py-8 2xl:max-w-[1600px]">
        {loadError && (
          <p role="alert" className="rounded-xl bg-alert-tint px-3 py-2 text-sm text-alert">
            {loadError} Retrying automatically…
          </p>
        )}
        {data === null && !loadError && <p role="status" className="h-[28rem] rounded-2xl bg-sand-deep p-5">Loading the room…</p>}
        {data && (
          <>
            <FloorMap
              tables={data.tables}
              parties={data.parties}
              layout={data.layout}
              fresh={freshTables}
              busyPartyIds={busyPartyIds}
              onAction={runAction}
              onRefused={(why) => showToast(why, "error", ERROR_TOAST_MS)}
              onSaveRoom={saveRoom}
              onMarkClean={markClean}
            />
            <TableSuggestions
              parties={data.parties}
              suggestions={suggestions}
              fresh={freshTables}
              busyPartyIds={busyPartyIds}
              onPick={(tableId, partyId) => setPicks((p) => withPick(p, tableId, partyId))}
              onNotifyFor={(party, table) => runAction(party.id, "notify", table.id)}
            />
          </>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_300px] lg:items-start 2xl:grid-cols-[1fr_340px]">
          <section aria-label="Parties in line" className="flex min-w-0 flex-col gap-3">
            {data === null && !loadError && <ListSkeleton />}
            {data?.parties.length === 0 && (
              <div className="py-4">
                <p className="max-w-lg font-display text-3xl leading-tight font-extrabold text-navy">No one is waiting. Share the QR code to start the line.</p>
                <p className="mt-2 max-w-lg text-ink">
                  Guests scan it to join from their phone. They&apos;ll show up here within seconds.
                </p>
              </div>
            )}
            {phoneGuests.length >= MANY_PARTIES && (
              <Button variant="ghost" className="h-11 self-end" onClick={() => setRemoveManyOpen(true)}>
                Remove several
              </Button>
            )}
            {data?.parties.map((party) => (
              <PartyRow
                key={party.id}
                party={party}
                now={now}
                ringed={ringed.has(party.id)}
                pending={pending[party.id]}
                onAction={(action) => requestAction(party, action)}
              />
            ))}
          </section>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
            <div className="flex flex-col items-start gap-3">
              <p className="font-display text-xl font-bold text-navy">Scan to join the line</p>
              <div className="rounded-lg bg-white p-3">
                {joinUrl ? (
                  <QRCodeSVG value={joinUrl} size={180} title="QR code to join the line" />
                ) : (
                  <div className="size-[180px] rounded-md bg-foam" />
                )}
              </div>
              <p className="w-full min-w-0 text-sm text-ink">{joinUrl ? <LinkText url={joinUrl} /> : " "}</p>
            </div>
            {/* Demo + owner only: the server refuses these for host PINs and other restaurants too. */}
            {isOwner && isDemo && (
              <>
                <Button variant="outline" className="h-11 bg-foam hover:bg-sand-deep" onClick={() => setConfirmSample(true)}>
                  Add sample guests
                </Button>
                <Button variant="secondary" className="h-11" onClick={() => setConfirmReset(true)}>
                  Reset demo
                </Button>
              </>
            )}
            {!isDemo && (
              <Link href={`/sign/${slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 bg-foam hover:bg-sand-deep")}>
                Print the QR sign
              </Link>
            )}
            {!isDemo && isOwner && (
              <Link href={`/settings/${slug}`} className={cn(buttonVariants({ variant: "secondary" }), "h-11")}>
                Name, tables and menu
              </Link>
            )}
          </aside>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the demo?"
        message="This clears the line, the tables and tonight's stats. Anyone who joined in the last 10 minutes keeps their spot. It can't be undone."
        confirmLabel="Yes, reset"
        busy={resetting}
        onConfirm={resetDemo}
        onCancel={() => setConfirmReset(false)}
      />
      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? "this party"}?`}
        message="They lose their place in line. It can't be undone."
        confirmLabel="Yes, remove"
        cancelLabel="Keep in line"
        onConfirm={() => {
          if (removing) void runAction(removing.id, "remove");
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
      {removeManyOpen && (
        <RemoveManyDialog
          parties={phoneGuests}
          now={now}
          busy={removingMany}
          onRemove={removeMany}
          onCancel={() => setRemoveManyOpen(false)}
        />
      )}
      <WalkInDialog
        open={walkInOpen}
        busy={addingWalkIn}
        error={walkInError}
        onAdd={addWalkIn}
        onCancel={closeWalkIn}
      />
      <TablePicker
        open={picker !== null && pickerParty !== undefined}
        partyName={pickerParty?.name ?? ""}
        partySize={pickerParty?.size ?? 0}
        actionLabel={picker?.action === "seat" ? "Seat" : "Notify"}
        options={pickerOptions}
        selected={pickedTable}
        busy={picker !== null && pending[picker.partyId] !== undefined}
        onSelect={setPickedTable}
        onConfirm={confirmPicker}
        onCancel={() => setPicker(null)}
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
              "rounded-2xl px-7 py-4 text-center font-display text-lg font-bold shadow-lift motion-safe:animate-fade-in sm:text-2xl 2xl:text-3xl",
              toast.tone === "order" ? "bg-coral text-navy" : "bg-alert text-surface",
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
    <div className="min-w-0">
      <dt className="text-xs text-sky sm:text-sm 2xl:text-base">{label}</dt>
      <dd className={cn("font-display text-xl font-extrabold whitespace-nowrap text-surface tabular-nums sm:text-3xl 2xl:text-4xl", alert && "text-coral")}>
        {value}
      </dd>
      {detail && <dd className="text-xs font-semibold text-coral-tint sm:text-sm 2xl:text-base">{detail}</dd>}
    </div>
  );
}

function PartyRow({
  party,
  now,
  ringed,
  pending,
  onAction,
}: {
  party: HostEntry;
  now: number;
  ringed: boolean;
  pending: HostAction | undefined;
  onAction: (action: HostAction) => void;
}) {
  const busy = pending !== undefined;
  const notified = party.status === "notified";
  const notifiedMinutes =
    notified && party.notifiedAt && now ? (now - new Date(party.notifiedAt).getTime()) / 60000 : 0;
  const overdue = notifiedMinutes >= NOTIFIED_WARN_MINUTES;
  const tableNumber = party.tableId ? party.tableId.replace(/^T/, "") : null;
  const kitchenMinutes = party.foodReadyAt && now ? minutesUntil(party.foodReadyAt, now) : null;

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-2xl bg-surface p-4 transition-colors duration-150 sm:flex-row sm:items-center 2xl:p-6",
        overdue && "bg-alert-tint",
        // New/changed pre-order: coral tint and a still coral band for a few seconds.
        ringed && "bg-coral-tint ring-4 ring-coral",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center font-display text-3xl font-extrabold text-navy tabular-nums 2xl:size-14 2xl:text-4xl">
          {party.position}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-display text-xl font-bold text-navy 2xl:text-3xl">{party.name}</p>
            {notified ? (
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums 2xl:text-sm",
                  overdue ? "bg-alert text-surface" : "bg-sea-tint text-sea-deep",
                )}
              >
                Notified {party.notifiedAt && now ? formatAgo(party.notifiedAt, now) : "just now"}
              </span>
            ) : null}
            {party.overBy != null && (
              <span className="rounded-md bg-alert-tint px-2 py-0.5 text-xs font-semibold text-alert tabular-nums 2xl:text-sm">
                {party.overBy} min over
              </span>
            )}
            {party.walkIn && (
              <span className="rounded-md bg-sand-deep px-2 py-0.5 text-xs font-semibold text-navy 2xl:text-sm">
                Walk-in
              </span>
            )}
            {tableNumber && (
              <span className="rounded-md bg-navy px-2 py-0.5 text-xs font-semibold text-surface 2xl:text-sm">
                Table {tableNumber}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground 2xl:text-lg">
            Party of {party.size}, waited {now ? formatWaited(party.joinedAt, now) : "…"}
            {party.overBy != null && party.quotedRange
              ? `, told ${party.quotedRange.tableFree ? "a table was free" : formatMinutes(party.quotedRange)}`
              : !notified && (party.estimate
                  ? <>, {formatRange(party.estimate)}{!party.estimate.tableFree && " to go"}</>
                  : `, no table seats ${party.size}`)}
          </p>
          {party.order.lines.length > 0 && (
            <p className={cn("mt-1.5 text-sm 2xl:text-lg", ringed && "font-medium")}>
              <span className="mr-1.5 rounded-md bg-coral px-2 py-0.5 text-xs font-bold text-navy tabular-nums 2xl:text-sm">
                Pre-order {formatPrice(party.order.total)}
              </span>
              {party.order.lines.map((line) => `${line.qty}× ${line.name}`).join(", ")}
            </p>
          )}
          {kitchenMinutes !== null && (
            <p className="mt-1.5 text-sm font-semibold text-sea-deep 2xl:text-lg">
              {kitchenMinutes > 0 ? `Kitchen: ready in ${kitchenMinutes} min` : "Kitchen: food is ready"}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:flex">
        {notified ? (
          <Button variant="secondary" className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base" disabled={busy} onClick={() => onAction("seat")}>
            {pending === "seat" ? "Seating…" : "Seated"}
          </Button>
        ) : (
          <Button variant="navy" className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base" disabled={busy} onClick={() => onAction("notify")}>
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
          <Button variant="secondary" className="h-11 sm:px-4 2xl:h-12 2xl:px-5 2xl:text-base" disabled={busy} onClick={() => onAction("seat")}>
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
        <div key={i} className="h-24 rounded-2xl bg-sand-deep" />
      ))}
    </>
  );
}
