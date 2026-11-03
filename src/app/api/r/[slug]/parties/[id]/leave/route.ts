import { partyAction } from "@/lib/api";

// Guest taps "I can't wait anymore". Open to guests (no PIN). Counted as a walkaway.
export const POST = partyAction({ status: "left", leftReason: "self" }, { hostOnly: false });
