"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { usePolling, useReconnecting } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem } from "@/lib/client-api";
import type { Insights } from "@/lib/insights";
import { formatPrice } from "@/lib/preorder";
import { cn } from "@/lib/utils";
import { HostGate, pinHeaders } from "./host-gate";
import { BusyHeatmap, WaitByHourChart } from "./insights-charts";
import { ReconnectingPill } from "./reconnecting-pill";

type InsightsResponse = { includeSample: boolean; insights: Insights };

// Live parties keep arriving during the demo, so refresh now and then.
const REFRESH_MS = 10_000;

const wholeDollars = (n: number) => formatPrice(n).replace(/\.00$/, "");
const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

export function InsightsView({ slug, restaurantName }: { slug: string; restaurantName: string }) {
  return (
    <HostGate slug={slug} restaurantName={restaurantName} area="Owner insights">
      {(pin, lock) => <InsightsDashboard slug={slug} restaurantName={restaurantName} pin={pin} onLock={lock} />}
    </HostGate>
  );
}

function InsightsDashboard({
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
  const [includeSample, setIncludeSample] = useState(true);
  const [data, setData] = useState<InsightsResponse | null>(null);
  // A real (non-connection) error; connection blips show the pill instead.
  const [error, setError] = useState<string | null>(null);
  const { reconnecting, report } = useReconnecting();
  // The toggle can change while a request is in flight; only the latest choice may win.
  const wantSample = useRef(true);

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
    } else if (result.status === 401) {
      onLock("Your PIN is no longer valid. Please enter it again.");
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
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10 2xl:max-w-[1600px]">
      <header className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href={`/host/${slug}`} className="text-sm font-medium text-muted-foreground hover:text-foreground">
            ← Host stand
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Owner insights</h1>
          <p className="text-muted-foreground">{restaurantName} · last 7 days</p>
        </div>
        <SampleToggle on={includeSample} onToggle={toggleSample} />
      </header>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error} Retrying automatically…
        </p>
      )}

      {!insights ? (
        <InsightsSkeleton />
      ) : (
        <div className={cn("flex flex-col gap-6 transition-opacity", updating && "opacity-60")} aria-busy={updating}>
          <Headline insights={insights} />

          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Average wait"
              value={insights.avgWaitMinutes === null ? "–" : `${insights.avgWaitMinutes} min`}
              detail="from joining to sitting down"
            />
            <StatCard
              label="Walkaway rate"
              value={percent(insights.walkawayRate)}
              detail={`${insights.walkaways} of ${insights.parties} ${insights.parties === 1 ? "party" : "parties"}`}
            />
            <StatCard
              label="Pre-order revenue"
              value={wholeDollars(insights.preorderRevenue)}
              detail="ordered before sitting down"
            />
            <StatCard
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
      <ReconnectingPill show={reconnecting} />
    </main>
  );
}

// Always says out loud whether the history is sample data.
function SampleToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <label className="flex cursor-pointer items-center gap-3">
        <span className="font-medium">Include sample week</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Include sample week"
          onClick={onToggle}
          className={cn(
            "relative h-7 w-12 shrink-0 rounded-full transition-colors",
            on ? "bg-emerald-700" : "bg-muted-foreground/40",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform",
              on && "translate-x-5",
            )}
          />
        </button>
      </label>
      <span
        className={cn(
          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
          on ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" : "bg-muted text-muted-foreground",
        )}
      >
        {on ? "Sample data + live data" : "Live data only"}
      </span>
    </div>
  );
}

function Headline({ insights }: { insights: Insights }) {
  if (insights.walkaways === 0) {
    return (
      <section className="rounded-2xl border bg-card p-6 sm:p-8">
        <p className="text-2xl font-bold tracking-tight sm:text-4xl">Last 7 days: no walkaways yet</p>
        <p className="mt-2 text-muted-foreground">
          When guests give up on the wait, the money they would have spent shows up here.
        </p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl bg-destructive p-6 text-white sm:p-8">
      <p className="text-sm font-semibold tracking-wide uppercase opacity-90">Revenue that walked out the door</p>
      <p className="mt-2 text-3xl leading-tight font-extrabold tracking-tight sm:text-5xl 2xl:text-6xl">
        Last 7 days: {insights.walkaways} {insights.walkaways === 1 ? "walkaway" : "walkaways"} ≈{" "}
        {wholeDollars(insights.lostRevenue)} lost revenue
      </p>
      <p className="mt-3 max-w-2xl opacity-90">
        Parties who gave up waiting or never came back when their table was ready, at the average check per guest.
      </p>
    </section>
  );
}

function StatCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <dt className="text-sm text-muted-foreground 2xl:text-base">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums sm:text-3xl 2xl:text-5xl">{value}</dd>
      <dd className="text-xs text-muted-foreground sm:text-sm 2xl:text-base">{detail}</dd>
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
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6">
      <h2 className="text-lg font-semibold 2xl:text-2xl">{title}</h2>
      {emptyText ? (
        <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed px-6 text-center text-muted-foreground">
          {emptyText} Turn on the sample week, or join the line to add live data.
        </div>
      ) : (
        children
      )}
      <p className="text-sm 2xl:text-base">
        <span className="font-semibold">What this means: </span>
        <span className="text-muted-foreground">{takeaway}</span>
      </p>
    </section>
  );
}

function InsightsSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading insights">
      <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-xl bg-muted" />
        <div className="h-80 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
