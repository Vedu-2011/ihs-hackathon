import { partyAction } from "@/lib/api";

// For mistakes (wrong name, duplicate). Not counted as a walkaway.
export const POST = partyAction({ status: "left", leftReason: "removed" }, { hostOnly: true });
