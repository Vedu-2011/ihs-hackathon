import { partyAction } from "@/lib/api";
import { ACCESS } from "@/lib/roles";

// Host gave up on a notified party that never came back. Counted as a walkaway.
export const POST = partyAction(
  { status: "left", leftReason: "no_show" },
  {
    access: ACCESS.host,
    onlyFrom: "notified",
    wrongStatusMessage: "Only parties that were notified can be marked as a no-show.",
  },
);
