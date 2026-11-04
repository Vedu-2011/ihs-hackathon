import { json, jsonError, requireHost, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { fireOrder } from "@/lib/food";
import { getRestaurant } from "@/lib/restaurants";
import { getParty, getTableStates, listParties, updatePartyStatus } from "@/lib/store";
import { tableViews } from "@/lib/tables";

// Host notifies a waiting party (PIN required). Optional body { tableId } holds that
// table for them ("Notify Alex for Table 5"); without it this is the plain manual Notify.
// The kitchen fires the party's pre-order now, so its food-ready time is set here.
// Only waiting parties: a repeat notify (e.g. from a stale second host tab) must not
// reset notifiedAt, or the 10-minute no-show warning would keep restarting.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]/notify">) {
  return safely(async () => {
    const denied = requireHost(request);
    if (denied) return denied;

    const { slug, id } = await ctx.params;
    const restaurant = getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const body: { tableId?: unknown } | null = await request.json().catch(() => null);
    const tableId = typeof body?.tableId === "string" ? body.tableId : null;

    const now = Date.now();
    const parties = await listParties(slug);
    if (tableId) {
      const table = tableViews(restaurant.tables, await getTableStates(restaurant), parties, now).find(
        (t) => t.id === tableId,
      );
      if (!table) return jsonError("We couldn't find that table.", 404);
      if (table.status !== "available") return jsonError(`Table ${table.number} isn't free right now.`, 409);
      if (table.reservedFor && table.reservedFor.partyId !== id) {
        return jsonError(`Table ${table.number} is already held for ${table.reservedFor.name}.`, 409);
      }
    }

    const party = await getParty(slug, id);
    const foodReadyAt = party ? fireOrder(party.preorder, restaurant.menu, parties, now, id) : null;

    const result = await updatePartyStatus(slug, id, { status: "notified", tableId, foodReadyAt }, "waiting");
    if (result.ok) return json({ party: result.party });
    return updateFailure(result.reason, "This party was already notified.");
  });
}
