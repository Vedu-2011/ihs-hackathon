import { partyAction } from "@/lib/api";

// Only waiting parties: a repeat notify (e.g. from a stale second host tab) must not
// reset notifiedAt, or the 10-minute no-show warning would keep restarting.
export const POST = partyAction(
  { status: "notified" },
  {
    hostOnly: true,
    onlyFrom: "waiting",
    wrongStatusMessage: "This party was already notified.",
  },
);
