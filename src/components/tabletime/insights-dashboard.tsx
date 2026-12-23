"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { usePolling, useReconnecting } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem } from "@/lib/client-api";
import type { Insights } from "@/lib/insights";
import { ACCESS, type Role } from "@/lib/roles";
import { formatPrice } from "@/lib/preorder";
import { cn } from "@/lib/utils";
import { HostGate, pinHeaders, SignedInAs } from "./host-gate";
import { BusyHeatmap, WaitByHourChart } from "./insights-charts";
import { ReconnectingPill } from "./reconnecting-pill";

type InsightsResponse = { includeSample: boolean; sampleAllowed: boolean; insights: Insights };

// Below this many parties in 7 days a new restaurant's numbers would mislead, so we say so.
export const ENOUGH_PARTIES = 10;

// Live parties keep arriving during the demo, so refresh now and then.
const REFRESH_MS = 10_000;

const wholeDollars = (n: number) => formatPrice(n).replace(/\.00$/, "");
const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

// `isDemo`: only the demo has the sample week (and its toggle).
export function InsightsView({ slug, restaurantName, isDemo }: { slug: string; restaurantName: string; isDemo: boolean }) {
  return (
    <HostGate slug={slug} restaurantName={restaurantName} area="Owner insights" access={ACCESS.owner}>
      {(pin, role, signOut) => (
        <InsightsDashboard slug={slug} restaurantName={restaurantName} isDemo={isDemo} pin={pin} role={role} onLock={signOut} />
      )}
    </HostGate>
  );
}

function InsightsDashboard({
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
  const [includeSample, setIncludeSample] = useState(isDemo);
  const [data, setData] = useState<InsightsResponse | null>(null);
  // A real (non-connection) error; connection blips show the pill instead.
  const [error, setError] = useState<string | null>(null);
  const { reconnecting, report } = useReconnecting();
  // The toggle can change while a request is in flight; only the latest choice may win.
  const wantSample = useRef(isDemo);

  async function load() {
    const sample = wantSample.current;
    const result = await apiRequest<InsightsResponse>(`/api/r/${slug}/insights?sample=${sample ? 1 : 0}`, {
      headers: pinHeaders(pin),
    });
    if (sample !== wantSample.current) return;
    const connectionProblem = isConnectionProblem(result);
    report(!connectionProblem);
    if (result.ok) {
      setData(result.data);
      setError(null);
    } else if (result.status === 401 || result.status === 403) {
      onLock(result.status === 401 ? "Your PIN is no longer valid. Please enter it again." : result.error);
    } else if (!connectionProblem) {
      setError(result.error);
    }
  }

  usePolling(load, REFRESH_MS);

  function toggleSample() {
    wantSample.current = !includeSample;
    setIncludeSample(!includeSample);
    void load();
  }

  const insights = data?.insights;
  const updating = data !== null && data.includeSample !== includeSample;

  return (
    <main className="flex w-full flex-1 flex-col">
      <header className="bg-linear-to-br from-navy to-navy-deep">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-6 pb-7 sm:flex-row sm:items-end sm:justify-between sm:px-6 2xl:max-w-[1600px] 2xl:pt-8">
          <div>
            <Link href={`/host/${slug}`} className="text-sm font-semibold text-sky transition-colors duration-150 hover:text-surface">
              ← Host stand
            </Link>
            <h1 className="mt-1 text-3xl font-extrabold text-surface sm:text-4xl 2xl:text-5xl">Owner insights</h1>
            <p className="text-sky 2xl:text-lg">{restaurantName} · last 7 days</p>
            <SignedInAs role={role} onSwitch={() => onLock(null)} />
          </div>
          {isDemo && <SampleToggle on={includeSample} onToggle={toggleSample} />}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8 2xl:max-w-[1600px]">
        {error && (
          <p role="alert" className="rounded-xl bg-alert-tint px-3 py-2 text-sm text-alert">
            {error} Retrying automatically…
          </p>
        )}

        {!insights ? (
          <InsightsSkeleton />
        ) : (
          <div className={cn("flex flex-col gap-6 transition-opacity duration-200", updating && "opacity-60")} aria-busy={updating}>
            {!isDemo && insights.parties < ENOUGH_PARTIES ? <NotEnoughYet parties={insights.parties} /> : <Headline insights={insights} />}

            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:gap-5">
              <StatCard
                tint="bg-foam"
                label="Average wait"
                value={insights.avgWaitMinutes === null ? "–" : `${insights.avgWaitMinutes} min`}
                detail="from joining to sitting down"
              />
              <StatCard
                tint="bg-coral-tint"
                label="Walkaway rate"
                value={percent(insights.walkawayRate)}
                detail={`${insights.walkaways} of ${insights.parties} ${insights.parties === 1 ? "party" : "parties"}`}
              />
              <StatCard
                tint="bg-sea-tint"
                label="Pre-order revenue"
                value={wholeDollars(insights.preorderRevenue)}
                detail="ordered before sitting down"
              />
              <StatCard
                tint="bg-sand-deep"
                label="Estimate accuracy"
                value={percent(insights.estimateAccuracy)}
                detail="of quotes within ±5 min"
              />
            </dl>

            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Average wait by hour"
                takeaway={insights.waitTakeaway}
                emptyText={insights.avgWaitMinutes === null ? "No seated parties in the last 7 days yet." : null}
              >
                <WaitByHourChart hours={insights.waitByHour} />
              </ChartCard>
              <ChartCard
                title="Busiest times"
                takeaway={insights.busyTakeaway}
                emptyText={insights.parties === 0 ? "No parties in the last 7 days yet." : null}
              >
                <BusyHeatmap grid={insights.busyGrid} />
              </ChartCard>
            </div>
          </div>
        )}
      </div>
      <ReconnectingPill show={reconnecting} />
    </main>
  );
}

// Always says out loud whether the history is sample data.
function SampleToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <label className="flex cursor-pointer items-center gap-3">
        <span className="font-semibold text-surface">Include sample week</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Include sample week"
          onClick={onToggle}
          className={cn(
            "relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200",
            on ? "bg-coral" : "bg-surface/25",
          )}
        >
          <span
            className={cn(
              "absolute top-1 left-1 size-6 rounded-full bg-surface shadow-soft transition-transform duration-200 ease-out",
              on && "translate-x-6",
            )}
          />
        </button>
      </label>
      <span
        className={cn(
          "rounded-full px-3 py-1 text-sm font-semibold",
          on ? "bg-coral-tint text-navy" : "bg-surface/15 text-surface",
        )}
      >
        {on ? "Sample data + live data" : "Live data only"}
      </span>
    </div>
  );
}

// A new restaurant with only a few parties: say so plainly instead of showing shaky numbers.
function NotEnoughYet({ parties }: { parties: number }) {
  return (
    <section className="rounded-3xl bg-sea-tint p-6 shadow-soft sm:p-8">
      <p className="font-display text-3xl font-extrabold text-navy sm:text-4xl">Not enough data yet</p>
      <p className="mt-2 max-w-2xl text-ink">
        {parties === 0 ? "No parties in the last 7 days yet." : `${parties} ${parties === 1 ? "party" : "parties"} in the last 7 days so far.`}{" "}
        Your wait times, walkaways and lost revenue fill in here after about {ENOUGH_PARTIES} parties. Everything you see is your own
        real line, never sample data.
      </p>
    </section>
  );
}

function Headline({ insights }: { insights: Insights }) {
  if (insights.walkaways === 0) {
    return (
      <section className="rounded-3xl bg-sea-tint p-6 shadow-soft sm:p-8">
        <p className="font-display text-3xl font-extrabold text-navy sm:text-4xl">Last 7 days: no walkaways yet</p>
        <p className="mt-2 text-ink">When guests give up on the wait, the money they would have spent shows up here.</p>
      </section>
    );
  }
  return (
    // Deep coral (not the bright #FF6B4A) so the white text passes AA.
    <section className="rounded-3xl bg-linear-to-br from-coral-deep to-[color-mix(in_oklab,var(--coral-deep),var(--navy)_25%)] p-6 text-surface shadow-lift sm:p-9">
      <p className="text-sm font-bold tracking-wide uppercase">Revenue that walked out the door</p>
      <p className="mt-2 font-display text-4xl leading-[1.05] font-extrabold sm:text-6xl 2xl:text-7xl">
        Last 7 days: {insights.walkaways} {insights.walkaways === 1 ? "walkaway" : "walkaways"} ≈{" "}
        {wholeDollars(insights.lostRevenue)} lost revenue
      </p>
      <p className="mt-4 max-w-2xl text-lg">
        Parties who gave up waiting or never came back when their table was ready, at the average check per guest.
      </p>
    </section>
  );
}

function StatCard({ tint, label, value, detail }: { tint: string; label: string; value: string; detail: string }) {
  return (
    <div className={cn("rounded-3xl px-5 py-4 shadow-soft 2xl:px-6 2xl:py-5", tint)}>
      <dt className="text-sm font-semibold text-navy 2xl:text-base">{label}</dt>
      <dd className="font-display text-2xl font-extrabold text-navy tabular-nums sm:text-4xl 2xl:text-6xl">{value}</dd>
      <dd className="text-xs text-ink sm:text-sm 2xl:text-base">{detail}</dd>
    </div>
  );
}

function ChartCard({
  title,
  takeaway,
  emptyText,
  children,
}: {
  title: string;
  takeaway: string;
  // Shown instead of the chart when there's nothing to plot.
  emptyText: string | null;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-surface p-5 shadow-soft sm:p-7">
      <h2 className="text-2xl font-bold 2xl:text-3xl">{title}</h2>
      {emptyText ? (
        <div className="flex h-[260px] items-center justify-center rounded-2xl bg-foam px-6 text-center text-ink">
          {emptyText} Turn on the sample week, or join the line to add live data.
        </div>
      ) : (
        children
      )}
      <p className="rounded-2xl bg-sand px-4 py-3 text-sm text-ink 2xl:text-base">
        <span className="font-bold text-navy">What this means: </span>
        {takeaway}
      </p>
    </section>
  );
}

function InsightsSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading insights">
      <div className="h-44 animate-pulse rounded-3xl bg-sand-deep" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-3xl bg-sand-deep" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-3xl bg-sand-deep" />
        <div className="h-80 animate-pulse rounded-3xl bg-sand-deep" />
      </div>
    </div>
  );
}
