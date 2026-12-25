"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { usePolling, useReconnecting } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem, postJson } from "@/lib/client-api";
import type { WaitRange } from "@/lib/estimate";
import { minutesUntil } from "@/lib/food";
import { guestError } from "@/lib/i18n/guest-text";
import { isActive, type Party, type PartyStatus } from "@/lib/party";
import type { PreorderSummary } from "@/lib/preorder";
import { alertTableReady, listenForFirstInteraction } from "@/lib/ready-alert";
import { DEMO_SLUG, type MenuItem } from "@/lib/restaurants";
import { clearSavedPartyId, loadSavedPartyId } from "@/lib/saved-party";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { LanguageSwitch, useGuestLanguage } from "./guest-language";
import { FriendlyMessage, LoadingBlocks } from "./guest-screen";
import { OrderLines, PreorderPanel } from "./preorder-panel";
import { ReconnectingPill } from "./reconnecting-pill";
import { TableAlert, useTableAlert } from "./table-alert";

type StatusData = {
  party: Party;
  position: number | null;
  startPosition: number;
  estimate: WaitRange | null;
  // Minutes past the top of the range they were told; null while they aren't.
  overBy: number | null;
  // Seats at the biggest table, only when this party doesn't fit it. They get no time: the host helps them.
  biggestTable: number | null;
  order: PreorderSummary;
  // The table the host called them to, if any.
  table: { id: string; number: number; seats: number } | null;
  // readyAt once the kitchen fired the order (at Notify); cookMinutes = time if fired now.
  food: { readyAt: string | null; cookMinutes: number | null };
};

const POLL_MS = 2000;
// After seating, polling stops; keep the food countdown moving with a local clock.
const FOOD_TICK_MS = 15_000;
// Past this many places the seats in the progress row get too thin to see.
const MAX_SEATS = 24;

export function StatusView({
  slug,
  partyId,
  menu,
  pushKey,
}: {
  slug: string;
  partyId: string;
  menu: MenuItem[];
  // Public key for "table ready" alerts; null = alerts aren't set up, so they're never offered.
  pushKey: string | null;
}) {
  const { language, t } = useGuestLanguage();
  const [data, setData] = useState<StatusData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const { reconnecting, report } = useReconnecting();
  // Updated on every poll so "notified X min ago" keeps counting.
  const [now, setNow] = useState(0);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const lastStatus = useRef<PartyStatus | null>(null);
  const lastLoad = useRef(0);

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

  async function load() {
    const thisLoad = ++lastLoad.current;
    const result = await apiRequest<StatusData>(`/api/r/${slug}/parties/${partyId}`);
    // A newer one is on its way: a late "waiting" must not hide "ready" and chime again.
    if (thisLoad !== lastLoad.current) return;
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
  }

  usePolling(load, POLL_MS, !finished);

  async function leaveLine() {
    setLeaving(true);
    setLeaveError(null);
    const result = await postJson<{ party: Party }>(`/api/r/${slug}/parties/${partyId}/leave`);
    setLeaving(false);
    setConfirmLeave(false);
    if (result.ok) {
      lastStatus.current = result.data.party.status;
      setData((d) => (d ? { ...d, party: result.data.party, position: null, estimate: null, overBy: null } : d));
    } else {
      setLeaveError(result.error);
    }
  }

  if (notFound) {
    return (
      <FriendlyMessage
        title={t.status.notFoundTitle}
        message={t.status.notFoundMessage}
        action={{ href: `/r/${slug}/join`, label: t.joinLine }}
      />
    );
  }

  if (!data) {
    if (reconnecting) {
      return (
        <FriendlyMessage
          title={t.status.offlineTitle}
          message={t.status.offlineMessage}
        />
      );
    }
    return <LoadingBlocks label={t.status.finding} />;
  }

  const { party, order } = data;

  return (
    <div className="flex flex-1 flex-col">
      {party.status === "waiting" && (
        <>
          <WaitingState data={data} slug={slug} pushKey={pushKey} onCalled={load}>
            {menu.length > 0 && (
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
            )}
          </WaitingState>
          {leaveError && (
            <p role="alert" className="mt-4 rounded-lg bg-alert-tint px-3 py-2 text-base text-alert">
              {guestError(leaveError, language)}
            </p>
          )}
          <Button
            variant="ghost"
            className="mt-8 h-12 text-base text-muted-foreground"
            onClick={() => setConfirmLeave(true)}
          >
            {t.leave.button}
          </Button>
          <ConfirmDialog
            open={confirmLeave}
            title={t.leave.title}
            message={t.leave.message}
            confirmLabel={t.leave.confirm}
            cancelLabel={t.leave.cancel}
            busyLabel={t.leave.working}
            busy={leaving}
            onConfirm={leaveLine}
            onCancel={() => setConfirmLeave(false)}
          />
        </>
      )}
      {party.status === "notified" && (
        <ReadyScreen slug={slug} party={party} order={order} table={data.table} foodReadyAt={data.food.readyAt} now={now} />
      )}
      {party.status === "seated" && (
        <>
          <FriendlyMessage
            title={t.seated.title}
            message={t.seated.thanks(party.name)}
            action={party.sample ? { href: "/then-and-now", label: t.ready.sampleChanges } : undefined}
          />
          {order.lines.length > 0 && (
            <section className="mt-10 rounded-2xl bg-surface p-5">
              <h2 className="text-xl font-bold">{t.seated.yourOrder}</h2>
              {data.food.readyAt && <FoodLine readyAt={data.food.readyAt} now={now} className="mt-1 text-sea-deep" />}
              <OrderLines order={order} className="mt-3" />
            </section>
          )}
        </>
      )}
      {party.status === "left" && (
        <FriendlyMessage
          title={t.leave.doneTitle}
          message={t.leave.doneMessage}
          action={{ href: `/r/${slug}/join`, label: t.leave.joinAgain }}
        />
      )}

      <ReconnectingPill show={reconnecting} label={t.status.reconnecting} />
    </div>
  );
}

function WaitingState({
  data,
  slug,
  pushKey,
  onCalled,
  children,
}: {
  data: StatusData;
  slug: string;
  pushKey: string | null;
  onCalled: () => Promise<void>;
  children: React.ReactNode;
}) {
  const { t } = useGuestLanguage();
  const alert = useTableAlert(slug, data.party.id, pushKey);
  const { party, position, startPosition, estimate, overBy, biggestTable } = data;
  // The range they were told, once they have waited past the top of it.
  // "!= null" also covers an answer from the version before this one, which has no overBy.
  const late = overBy != null ? party.quotedRange : undefined;
  // How far the party has moved from where it started toward #1.
  const progress =
    position === null ? 0 : startPosition <= 1 ? 1 : (startPosition - position) / (startPosition - 1);
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const seats = Math.min(startPosition, MAX_SEATS);

  return (
    <div className="flex flex-col gap-7">
      <div>
        {/* For screen readers: the big number below is this page's headline to everyone else. */}
        <h1 className="sr-only">{t.pageTitle.status}</h1>
        <p className="text-lg text-navy">
          {party.name}, {t.partyOfInline(party.size)}
        </p>
        <div aria-live="polite" className="mt-5">
          <p className="text-xl font-semibold text-navy">{t.status.beforePosition}</p>
          <p className="-ml-1 font-display text-[9.5rem] leading-[0.86] font-extrabold tracking-[-0.06em] text-coral-deep tabular-nums">
            #{position ?? "–"}
          </p>
          <p className="mt-2 text-xl font-semibold text-navy">{t.status.afterPosition}</p>
          {/* Past the top of their range, a new number would be wrong more often than right (docs/WRONG-WAIT.md), so none is shown. */}
          {biggestTable ? (
            <p className="mt-3 font-display text-3xl leading-tight font-extrabold text-navy">{t.status.tooBig(biggestTable)}</p>
          ) : late ? (
            <>
              <p className="mt-3 font-display text-3xl leading-tight font-extrabold text-navy">{t.late.title}</p>
              <p className="mt-2 text-lg text-navy">
                {t.late.said(late)} {t.late.cantTell} {t.late.place}
              </p>
            </>
          ) : (
            estimate && <p className="mt-3 font-display text-3xl leading-tight font-extrabold text-navy">{t.waitRange(estimate)}</p>
          )}
        </div>
      </div>

      {party.sample ? <SampleCall slug={slug} partyId={party.id} onCalled={onCalled} /> : slug === DEMO_SLUG && <DemoHint />}

      <div>
        {/* One seat per place, from where they joined (left) to the front (right). Theirs is coral. */}
        <div
          role="progressbar"
          aria-label={t.status.progressLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="flex h-5 gap-1"
        >
          {Array.from({ length: seats }, (_, i) => {
            const place = seats - i;
            return (
              <span
                key={place}
                className={cn(
                  "min-w-0 flex-1 rounded-md transition-colors duration-150",
                  place === Math.min(position ?? 0, seats) ? "bg-coral" : place < (position ?? 0) ? "bg-navy" : "bg-sand-deep",
                )}
              />
            );
          })}
        </div>
        <div className="mt-2 flex justify-between">
          <span>{t.status.joinedAt(startPosition)}</span>
          <span className={cn(position === 1 && "font-bold text-navy")}>{position === 1 ? t.status.next : t.status.frontOfLine}</span>
        </div>
      </div>

      <TableAlert alert={alert} />

      {children}

      {/* With the alert on, they don't have to. */}
      {alert.state !== "on" && <p className="text-muted-foreground">{t.status.keepOpen}</p>}
    </div>
  );
}

// Nobody works at the sample restaurant, so the visitor calls themselves: one tap here, or from the host stand.
function SampleCall({ slug, partyId, onCalled }: { slug: string; partyId: string; onCalled: () => Promise<void> }) {
  const { language, t } = useGuestLanguage();
  const [calling, setCalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function callMe() {
    setCalling(true);
    setError(null);
    const result = await postJson<{ party: Party }>(`/api/r/${slug}/parties/${partyId}/sample-call`);
    if (result.ok) await onCalled();
    else setError(result.error);
    setCalling(false);
  }

  return (
    <section className="flex flex-col items-start gap-2 rounded-2xl bg-sand-deep p-5">
      <h2 className="text-xl font-bold">{t.status.sampleTitle}</h2>
      <p>{t.status.sampleBody}</p>
      <Button className="mt-2 h-14 w-full text-lg" disabled={calling} onClick={callMe}>
        {calling ? t.status.sampleCalling : t.status.sampleCall}
      </Button>
      {error && (
        <p role="alert" className="w-full rounded-lg bg-alert-tint px-3 py-2 text-alert">
          {guestError(error, language)}
        </p>
      )}
      <Link href={`/host/${slug}`} target="_blank" className="py-2.5 font-semibold text-navy underline underline-offset-4">
        {t.status.sampleLink}
      </Link>
    </section>
  );
}

// Someone who typed their own name at the made-up restaurant. A presenter may be the host, so no button here.
function DemoHint() {
  const { t } = useGuestLanguage();
  return (
    <section className="flex flex-col items-start gap-2 rounded-2xl bg-sand-deep p-5">
      <h2 className="text-xl font-bold">{t.status.demoTitle}</h2>
      <p>{t.status.demoBody}</p>
      <Link href={`/host/${DEMO_SLUG}`} target="_blank" className="py-2.5 font-semibold text-navy underline underline-offset-4">
        {t.status.demoLink}
      </Link>
    </section>
  );
}

// Full-screen, high-contrast: the guest should see it from across the room.
function ReadyScreen({
  slug,
  party,
  order,
  table,
  foodReadyAt,
  now,
}: {
  slug: string;
  party: Party;
  order: PreorderSummary;
  table: StatusData["table"];
  foodReadyAt: string | null;
  now: number;
}) {
  const { t } = useGuestLanguage();

  return (
    <div
      data-table-ready
      // The one moving moment on this page: waiting turns green. Deep sea-foam (not the bright #2BB39A) so the white text passes AA.
      className="motion-safe:animate-fade-in fixed inset-0 z-40 flex flex-col overflow-y-auto bg-sea-deep px-6 pt-2.5 pb-8 text-center text-surface"
    >
      <div className="flex w-full shrink-0 justify-end">
        <LanguageSwitch />
      </div>
      <div
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="flex flex-1 flex-col items-center justify-center-safe gap-5"
      >
        <p className="text-xl font-semibold">{party.name}, {t.partyOfInline(party.size)}</p>
        <h1 className="py-6 font-display text-6xl leading-[1.02] font-extrabold text-surface">{t.ready.title}</h1>
        {table && (
          <p className="relative rounded-xl bg-surface px-7 py-3 font-display text-5xl font-extrabold text-sea-darker">
            {t.ready.table(table.number)}
          </p>
        )}
        <p className="text-2xl font-medium">{t.ready.goToHost}</p>
        <p className="text-lg tabular-nums">
          {t.ready.notified(party.notifiedAt, now)}
        </p>
        {order.lines.length > 0 && (
          <section className="mt-2 w-full max-w-sm rounded-2xl bg-sea-darker p-5 text-left">
            <h2 className="text-lg font-bold text-surface">
              {foodReadyAt ? <FoodLine readyAt={foodReadyAt} now={now} /> : t.ready.orderInKitchen}
            </h2>
            <OrderLines order={order} className="mt-3 text-surface" inverted />
          </section>
        )}
      </div>
      {/* Not for real guests: they have a table to walk to. Outside the alert, so it isn't read out again each minute. */}
      {party.sample && (
        <nav className="mt-2 flex flex-col items-center text-lg font-semibold underline underline-offset-4">
          <Link href="/then-and-now" className="py-2.5">
            {t.ready.sampleChanges}
          </Link>
          <Link href={`/host/${slug}`} target="_blank" className="py-2.5">
            {t.ready.sampleHost}
          </Link>
        </nav>
      )}
    </div>
  );
}

// "Your food: ready in about 6 min", then "Food is ready".
function FoodLine({ readyAt, now, className }: { readyAt: string; now: number; className?: string }) {
  const { t } = useGuestLanguage();
  const minutes = now ? minutesUntil(readyAt, now) : null;
  return (
    <span className={className}>
      {minutes === 0 ? t.food.ready : t.food.readyIn(minutes)}
    </span>
  );
}
