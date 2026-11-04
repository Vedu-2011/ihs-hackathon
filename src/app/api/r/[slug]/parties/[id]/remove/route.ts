import { partyAction } from "@/lib/api";
import { ACCESS } from "@/lib/roles";

// For mistakes (wrong name, duplicate). Not counted as a walkaway.
export const POST = partyAction({ status: "left", leftReason: "removed" }, { access: ACCESS.host });
