import { json, jsonError, requireHost, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { getRestaurant } from "@/lib/restaurants";
import { updatePartyStatus, updateTable } from "@/lib/store";

// Host seats a party (PIN required). If they were notified for a table, that table
// becomes occupied by them; otherwise this is the plain manual Seat.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]/seat">) {
  return safely(async () => {
    const denied = requireHost(request);
    if (denied) return denied;

    const { slug, id } = await ctx.params;
    const restaurant = getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const result = await updatePartyStatus(slug, id, { status: "seated" });
    if (!result.ok) return updateFailure(result.reason);
    const { party } = result;
    if (party.tableId) await updateTable(restaurant, party.tableId, { kind: "seat", partyId: party.id });
    return json({ party });
  });
}
