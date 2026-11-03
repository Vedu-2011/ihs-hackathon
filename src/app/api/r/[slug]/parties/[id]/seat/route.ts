import { partyAction } from "@/lib/api";

export const POST = partyAction({ status: "seated" }, { hostOnly: true });
