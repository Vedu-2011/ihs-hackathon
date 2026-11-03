import { partyAction } from "@/lib/api";

// Host gave up on a notified party that never came back. Counted as a walkaway.
export const POST = partyAction(
  { status: "left", leftReason: "no_show" },
  {
    hostOnly: true,
    onlyFrom: "notified",
    wrongStatusMessage: "Only parties that were notified can be marked as a no-show.",
  },
);
