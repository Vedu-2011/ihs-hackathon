"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePolling, useReconnecting } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem, postJson } from "@/lib/client-api";
import { formatRange, type WaitRange } from "@/lib/estimate";
import { minutesUntil } from "@/lib/food";
import { formatAgo, isActive, type Party, type PartyStatus } from "@/lib/party";
import type { PreorderSummary } from "@/lib/preorder";
import { alertTableReady, listenForFirstInteraction } from "@/lib/ready-alert";
import type { MenuItem } from "@/lib/restaurants";
import { clearSavedPartyId, loadSavedPartyId } from "@/lib/saved-party";
import { ConfirmDialog } from "./confirm-dialog";
import { FriendlyMessage, LoadingBlocks } from "./guest-screen";
import { OrderLines, PreorderPanel } from "./preorder-panel";
import { ReconnectingPill } from "./reconnecting-pill";

type StatusData = {
  party: Party;
  position: number | null;
  startPosition: number;
  estimate: WaitRange | null;
  order: PreorderSummary;
  // The table the host called them to, if any.
  table: { id: string; number: number; seats: number } | null;
  // readyAt once the kitchen fired the order (at Notify); cookMinutes = time if fired now.
  food: { readyAt: string | null; cookMinutes: number | null };
};

const POLL_MS = 2000;
// After seating, polling stops; keep the food countdown moving with a local clock.
const FOOD_TICK_MS = 15_000;

export function StatusView({ slug, partyId, menu }: { slug: string; partyId: string; menu: MenuItem[] }) {
  const [data, setData] = useState<StatusData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const { reconnecting, report } = useReconnecting();
  // Updated on every poll so "notified X min ago" keeps counting.
  const [now, setNow] = useState(0);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const lastStatus = useRef<PartyStatus | null>(null);

  useEffect(() => listenForFirstInteraction(), []);

  // Close the leave dialog if the guest navigates away (Next.js keeps hidden pages alive).
  useLayoutEffect(() => {
    return () => {
      setConfirmLeave(false);
      setLeaveError(null);
    };
  }, []);

  // Seated stops polling, but the food countdown should keep moving until it's ready.
  const foodReadyAt = data?.food.readyAt ?? null;
  const seated = data?.party.status === "seated";
  useEffect(() => {
    if (!seated || !foodReadyAt) return;
    const timer = setInterval(() => setNow(Date.now()), FOOD_TICK_MS);
    return () => clearInterval(timer);
  }, [seated, foodReadyAt]);

  // Seated and left are final, so stop polling once we reach them.
  const finished = notFound || (data !== null && !isActive(data.party));

  usePolling(
    async () => {
      const result = await apiRequest<StatusData>(`/api/r/${slug}/parties/${partyId}`);
      setNow(Date.now());
      report(!isConnectionProblem(result));
      if (result.ok) {
        // Buzz + chime only on the change to "ready", not when the page opens already ready.
        const status = result.data.party.status;
        if (status === "notified" && lastStatus.current === "waiting") alertTableReady();
        lastStatus.current = status;
        setData(result.data);
      } else if (result.status === 404) {
        setNotFound(true);
        if (loadSavedPartyId(slug) === partyId) clearSavedPartyId(slug);
      }
      // Any other failure: keep showing the last known state. After a few in a row
      // the "Reconnecting…" pill appears (see useReconnecting).
    },
    POLL_MS,
    !finished,
  );

  async function leaveLine() {
    setLeaving(true);
    setLeaveError(null);
    const result = await postJson<{ party: Party }>(`/api/r/${slug}/parties/${partyId}/leave`);
    setLeaving(false);
    setConfirmLeave(false);
    if (result.ok) {
      lastStatus.current = result.data.party.status;
      setData((d) => (d ? { ...d, party: result.data.party, position: null, estimate: null } : d));
    } else {
      setLeaveError(result.error);
    }
  }

  if (notFound) {
    return (
      <FriendlyMessage
        title="We couldn't find your spot"
        message="This link may be old, or the host removed this party from the line."
        action={{ href: `/r/${slug}/join`, label: "Join the line" }}
      />
    );
  }

  if (!data) {
    if (reconnecting) {
      return (
        <FriendlyMessage
          title="Can't connect right now"
          message="Check your connection. This page will keep trying automatically."
        />
      );
    }
    return <LoadingBlocks label="Finding your spot in line…" />;
  }

  const { party, order } = data;

  return (
    <div className="flex flex-1 flex-col">
      {party.status === "waiting" && (
        <>
          <WaitingState data={data}>
            <PreorderPanel
              slug={slug}
              partyId={partyId}
              menu={menu}
              preorder={party.preorder}
              order={order}
              cookMinutes={data.food.cookMinutes}
              onSaved={(saved, savedOrder) =>
                setData((d) => (d ? { ...d, party: saved, order: savedOrder } : d))
              }
            />
          </WaitingState>
          {leaveError && (
            <p role="alert" className="mt-4 rounded-xl bg-alert-tint px-3 py-2 text-center text-sm text-alert">
              {leaveError}
            </p>
          )}
          <Button
            variant="ghost"
            className="mt-8 h-12 text-base text-muted-foreground"
            onClick={() => setConfirmLeave(true)}
          >
            I can&apos;t wait anymore
          </Button>
          <ConfirmDialog
            open={confirmLeave}
            title="Leave the line?"
            message="You'll lose your spot and the restaurant will free it up for the next party."
            confirmLabel="Yes, leave"
            cancelLabel="Stay in line"
            busy={leaving}
            onConfirm={leaveLine}
            onCancel={() => setConfirmLeave(false)}
          />
        </>
      )}
      {party.status === "notified" && (
        <ReadyScreen party={party} order={order} table={data.table} foodReadyAt={data.food.readyAt} now={now} />
      )}
      {party.status === "seated" && (
        <>
          <FriendlyMessage title="Enjoy your meal!" message={`Thanks for waiting, ${party.name}.`} />
          {order.lines.length > 0 && (
            <section className="mt-8 rounded-3xl bg-surface p-5 shadow-soft">
              <h2 className="text-xl font-bold">Your pre-order</h2>
              {data.food.readyAt && <FoodLine readyAt={data.food.readyAt} now={now} className="mt-1 text-sea-deep" />}
              <OrderLines order={order} className="mt-3" />
            </section>
          )}
        </>
      )}
      {party.status === "left" && (
        <FriendlyMessage
          title="You've left the line"
          message="Changed your mind? You can join again any time."
          action={{ href: `/r/${slug}/join`, label: "Join again" }}
        />
      )}

      <ReconnectingPill show={reconnecting} />
    </div>
  );
}

function WaitingState({ data, children }: { data: StatusData; children: React.ReactNode }) {
  const { party, position, startPosition, estimate } = data;
  // How far the party has moved from where it started toward #1.
  const progress =
    position === null ? 0 : startPosition <= 1 ? 1 : (startPosition - position) / (startPosition - 1);
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <div className="flex flex-col items-center gap-7 text-center">
      <div aria-live="polite" className="flex flex-col items-center">
        <p className="text-lg font-medium text-muted-foreground">You&apos;re</p>
        {/* coral-deep on coral-tint: the bright coral fails contrast as text. */}
        <p className="mt-2 flex size-44 items-center justify-center rounded-full bg-coral-tint font-display text-8xl leading-none font-extrabold tracking-tighter text-coral-deep tabular-nums">
          #{position ?? "–"}
        </p>
        <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-lg">
          <span className="text-muted-foreground">in line</span>
          {estimate && (
            <span className="rounded-full bg-surface px-4 py-1.5 font-display text-xl font-bold text-navy shadow-soft">
              {formatRange(estimate)}
            </span>
          )}
        </p>
      </div>

      <div className="w-full">
        <div
          role="progressbar"
          aria-label="Progress toward the front of the line"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-3.5 w-full overflow-hidden rounded-full bg-sea-tint"
        >
          <div
            className="h-full rounded-full bg-coral transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(percent, 4)}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between text-sm text-muted-foreground">
          <span>Joined at #{startPosition}</span>
          <span>{position === 1 ? "You're next!" : "Front of the line"}</span>
        </div>
      </div>

      {children}

      <div className="w-full rounded-2xl bg-surface px-4 py-3 shadow-soft">
        <p className="font-semibold text-navy">{party.name}</p>
        <p className="text-sm text-muted-foreground">Party of {party.size}</p>
      </div>

      <p className="text-sm text-muted-foreground">Keep this page open. It updates automatically.</p>
    </div>
  );
}

// Full-screen, high-contrast: the guest should see it from across the room.
function ReadyScreen({
  party,
  order,
  table,
  foodReadyAt,
  now,
}: {
  party: Party;
  order: PreorderSummary;
  table: StatusData["table"];
  foodReadyAt: string | null;
  now: number;
}) {
  const ago = party.notifiedAt && now ? formatAgo(party.notifiedAt, now) : "just now";

  return (
    <div
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      // Deep sea-foam (not the bright #2BB39A) so the white text passes AA.
      className="fixed inset-0 z-40 flex flex-col items-center justify-center-safe gap-5 overflow-y-auto bg-linear-to-b from-sea-deep to-sea-darker px-6 py-8 text-center text-surface"
    >
      <p className="text-base font-semibold tracking-wide uppercase">{party.name} · party of {party.size}</p>
      <div className="relative flex items-center justify-center py-6">
        {/* A ring that gently breathes out behind the message. */}
        <span
          aria-hidden
          className="absolute size-72 rounded-full bg-sea/40 motion-safe:animate-ready-pulse"
        />
        <h1 className="relative font-display text-6xl leading-[1.02] font-extrabold text-surface">
          Your table is ready!
        </h1>
      </div>
      {table && (
        <p className="rounded-full bg-surface px-6 py-2 font-display text-3xl font-extrabold text-sea-darker shadow-lift">
          Table {table.number}
        </p>
      )}
      <p className="text-2xl font-medium">Please head to the host stand</p>
      <p className="mt-2 rounded-full bg-sea-darker px-4 py-1.5 text-base tabular-nums">
        Notified {ago}
      </p>
      {order.lines.length > 0 && (
        <section className="mt-2 w-full max-w-sm rounded-3xl bg-surface/12 p-5 text-left">
          <h2 className="text-lg font-bold text-surface">
            {foodReadyAt ? <FoodLine readyAt={foodReadyAt} now={now} /> : "Your pre-order is being prepared"}
          </h2>
          <OrderLines order={order} className="mt-3 text-surface" inverted />
        </section>
      )}
    </div>
  );
}

// "Your food: ready in about 6 min", then "Food is ready".
function FoodLine({ readyAt, now, className }: { readyAt: string; now: number; className?: string }) {
  const minutes = now ? minutesUntil(readyAt, now) : null;
  return (
    <span className={className}>
      {minutes === 0 ? "Food is ready" : `Your food: ready in about ${minutes ?? "…"} min`}
    </span>
  );
}
