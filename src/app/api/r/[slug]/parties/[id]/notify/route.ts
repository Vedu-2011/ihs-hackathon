import { partyAction } from "@/lib/api";

export const POST = partyAction({ status: "notified" }, { hostOnly: true });
