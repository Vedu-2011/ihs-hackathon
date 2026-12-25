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
  // Too few parties to draw advice from: show the counts, keep the conclusions back.
  const tooFew = !isDemo && insights !== undefined && insights.parties < ENOUGH_PARTIES;
  const updating = data !== null && data.includeSample !== includeSample;

  return (
    <main className="flex w-full flex-1 flex-col">
      <header className="bg-navy">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 2xl:max-w-[1600px]">
          <div>
            <Link href={`/host/${slug}`} className="-my-1 inline-block py-2 text-sm font-semibold text-sky transition-colors duration-150 hover:text-surface">
              Host stand
            </Link>
            <h1 className="text-3xl leading-tight font-extrabold text-surface 2xl:text-4xl">Owner insights</h1>
            <p className="text-sky 2xl:text-lg">{restaurantName}</p>
            <SignedInAs role={role} onSwitch={() => onLock(null)} />
          </div>
          {isDemo && <SampleToggle on={includeSample} onToggle={toggleSample} />}
        </div>
      </header>

      <div id="content" tabIndex={-1} className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 outline-none sm:px-6 lg:py-14 2xl:max-w-[1600px]">
        {error && (
          <p role="alert" className="rounded-lg bg-alert-tint px-3 py-2 text-sm text-alert">
            {error} Retrying automatically…
          </p>
        )}

        {!insights ? (
          <InsightsSkeleton />
        ) : (
          <div className={cn("flex flex-col gap-14 transition-opacity duration-150 lg:gap-20", updating && "opacity-60")} aria-busy={updating}>
            {tooFew ? <NotEnoughYet parties={insights.parties} /> : <Headline insights={insights} />}

            <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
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
                value={tooFew ? "–" : percent(insights.estimateAccuracy)}
                detail="of quotes were within 5 minutes"
                note={data?.includeSample ? "Made-up sample data" : undefined}
              />
            </dl>

            <div className="grid gap-14 lg:grid-cols-2 lg:gap-16">
              <ChartCard
                title="Average wait by hour"
                takeaway={tooFew ? null : insights.waitTakeaway}
                isDemo={isDemo}
                emptyText={insights.avgWaitMinutes === null ? "No seated parties in the last 7 days yet." : null}
              >
                <WaitByHourChart hours={insights.waitByHour} />
              </ChartCard>
              <ChartCard
                title="Busiest times"
                takeaway={tooFew ? null : insights.busyTakeaway}
                isDemo={isDemo}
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
            "relative h-8 w-14 shrink-0 rounded-full transition-colors duration-150",
            on ? "bg-coral" : "bg-surface/25",
          )}
        >
          <span
            className={cn(
              "absolute top-1 left-1 size-6 rounded-full bg-surface shadow-soft",
              on && "translate-x-6",
            )}
          />
        </button>
      </label>
      <span
        className={cn(
          "text-sm text-sky",
        )}
      >
        {on ? "Showing sample data plus live data" : "Showing live data only"}
      </span>
    </div>
  );
}

// A new restaurant with only a few parties: say so plainly instead of showing shaky numbers.
function NotEnoughYet({ parties }: { parties: number }) {
  return (
    <section>
      <p className="font-display text-5xl leading-none font-extrabold text-navy sm:text-7xl">Not enough data yet</p>
      <p className="mt-5 max-w-2xl text-lg text-ink">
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
      <section>
        <p className="font-display text-5xl leading-none font-extrabold text-navy sm:text-7xl">Last 7 days: no walkaways yet</p>
        <p className="mt-5 max-w-2xl text-lg text-ink">When guests give up on the wait, the money they would have spent shows up here.</p>
      </section>
    );
  }
  return (
    <section>
      <p className="font-display text-2xl font-extrabold text-navy sm:text-4xl 2xl:text-5xl">
        Last 7 days: {insights.walkaways} {insights.walkaways === 1 ? "walkaway" : "walkaways"} ≈{" "}
        <span className="my-1 block text-[clamp(5rem,20vw,13rem)] leading-[0.9] tracking-[-0.04em] text-coral-deep tabular-nums">
          {wholeDollars(insights.lostRevenue)}{" "}
        </span>
        lost revenue
      </p>
      <p className="mt-6 max-w-2xl text-lg text-ink">
        Parties who gave up waiting or never came back when their table was ready, at the average check per guest.
      </p>
    </section>
  );
}

function StatCard({ label, value, detail, note }: { label: string; value: string; detail: string; note?: string }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-navy 2xl:text-base">{label}</dt>
      <dd className="font-display text-4xl font-extrabold text-navy tabular-nums sm:text-5xl 2xl:text-6xl">{value}</dd>
      {note && <dd className="text-sm font-semibold text-coral-deep 2xl:text-base">{note}</dd>}
      <dd className="text-sm text-ink 2xl:text-base">{detail}</dd>
    </div>
  );
}

function ChartCard({
  title,
  takeaway,
  isDemo,
  emptyText,
  children,
}: {
  title: string;
  takeaway: string | null;
  isDemo: boolean;
  // Shown instead of the chart when there's nothing to plot.
  emptyText: string | null;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="text-2xl font-bold 2xl:text-3xl">{title}</h2>
      {!emptyText && takeaway && <p className="-mt-2 max-w-[60ch] text-ink 2xl:text-lg">{takeaway}</p>}
      {emptyText ? (
        <div className="flex h-[260px] items-center rounded-2xl bg-foam px-6 text-ink">
          {emptyText} {isDemo ? "Turn on the sample week, or join the line to add live data." : "It fills in as guests join your line."}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

function InsightsSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status">
      <p className="h-64 rounded-2xl bg-sand-deep p-5">Loading insights…</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-sand-deep" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 rounded-2xl bg-sand-deep" />
        <div className="h-80 rounded-2xl bg-sand-deep" />
      </div>
    </div>
  );
}
