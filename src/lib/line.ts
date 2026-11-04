// Pure helpers that turn a restaurant's list of parties into line order, wait
// estimates and tonight's host stats. No I/O: callers pass the parties and the time.

import { estimateWait, TURN_WINDOW_HOURS, turnIntervalMinutes, type WaitRange } from "./estimate";
import { isActive, type Party } from "./party";
import { preorderTotal } from "./preorder";
import type { MenuItem } from "./restaurants";

const ms = (iso: string) => new Date(iso).getTime();
const withinWindow = (iso: string | null, now: number) =>
  iso !== null && ms(iso) >= now - TURN_WINDOW_HOURS * 60 * 60 * 1000;

// Parties still in line, oldest first.
export function activeInOrder(parties: Party[]): Party[] {
  return parties.filter(isActive).sort((a, b) => ms(a.joinedAt) - ms(b.joinedAt));
}

export function currentTurnInterval(parties: Party[], now: number): number {
  const seatedTimes = parties.flatMap((p) => (p.seatedAt ? [p.seatedAt] : []));
  return turnIntervalMinutes(seatedTimes, now);
}

// Where this party stood when it joined: 1 + everyone who joined earlier and was
// still in line at that moment. Worked out from timestamps, so nothing extra is stored.
export function startPositionOf(party: Party, parties: Party[]): number {
  const joined = ms(party.joinedAt);
  const stillInLineAt = (p: Party, t: number) =>
    (p.seatedAt === null || ms(p.seatedAt) > t) && (p.leftAt === null || ms(p.leftAt) > t);
  const ahead = parties.filter(
    (p) => p.id !== party.id && ms(p.joinedAt) < joined && stillInLineAt(p, joined),
  );
  return ahead.length + 1;
}

export type LineEntry = Party & { position: number; estimate: WaitRange };

// Everyone in line with their position and current estimate.
export function lineWithEstimates(parties: Party[], now: number): LineEntry[] {
  const turn = currentTurnInterval(parties, now);
  return activeInOrder(parties).map((party, index) => ({
    ...party,
    position: index + 1,
    estimate: estimateWait(index + 1, party.size, turn),
  }));
}

export type TonightStats = {
  waitingNow: number;
  // Average joined → seated minutes for parties seated in the last 12h; null if none.
  avgWaitMinutes: number | null;
  walkaways: number;
  lostRevenue: number;
  // Pre-order totals for parties that joined in the last 12h and were seated or are
  // still in line. Walkaways' (and removed parties') orders are never served, so they don't count.
  preorderRevenue: number;
};

// Walkaway = left the line on their own or didn't show after being notified.
export function isWalkaway(party: Party): boolean {
  return party.status === "left" && (party.leftReason === "self" || party.leftReason === "no_show");
}

export function tonightStats(
  parties: Party[],
  now: number,
  avgCheckPerPerson: number,
  menu: MenuItem[],
): TonightStats {
  const seated = parties.filter((p) => withinWindow(p.seatedAt, now));
  const walkaways = parties.filter((p) => isWalkaway(p) && withinWindow(p.leftAt, now));
  const preordering = parties.filter(
    (p) => withinWindow(p.joinedAt, now) && (p.status === "seated" || isActive(p)),
  );
  // Summed in cents so many small prices don't drift.
  const preorderCents = preordering.reduce(
    (sum, p) => sum + Math.round(preorderTotal(p.preorder, menu) * 100),
    0,
  );

  const avgWaitMinutes =
    seated.length === 0
      ? null
      : Math.round(
          seated.reduce((sum, p) => sum + (ms(p.seatedAt!) - ms(p.joinedAt)), 0) / seated.length / 60000,
        );

  return {
    waitingNow: parties.filter(isActive).length,
    avgWaitMinutes,
    walkaways: walkaways.length,
    lostRevenue: walkaways.reduce((sum, p) => sum + p.size * avgCheckPerPerson, 0),
    preorderRevenue: preorderCents / 100,
  };
}
