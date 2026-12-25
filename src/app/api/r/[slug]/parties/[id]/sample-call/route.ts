import { json, jsonError, limitGuest, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { afterResponse, sendTableReady } from "@/lib/push";
import { getRestaurant } from "@/lib/restaurant-store";
import { DEMO_ONLY, DEMO_SLUG } from "@/lib/restaurants";
import { callSampleVisitor, NO_SAMPLE_TABLE, SAMPLE_VISITORS_ONLY } from "@/lib/sample-line";

// "Call me to a table" on the sample line: nobody works at the made-up restaurant, so a visitor who
// joined with one tap can play the host from their own phone. No PIN, so it's the demo restaurant
// only, and only for one-tap visitors. A real guest can never call themselves.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]/sample-call">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    const slowDown = limitGuest(request, slug, id);
    if (slowDown) return slowDown;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    if (slug !== DEMO_SLUG) return jsonError(DEMO_ONLY, 403);

    const call = await callSampleVisitor(restaurant, id);
    if (!call.ok) {
      if (call.reason === "not_a_visitor") return jsonError(SAMPLE_VISITORS_ONLY, 403);
      if (call.reason === "no_table") return jsonError(NO_SAMPLE_TABLE, 409);
      return updateFailure(call.reason);
    }
    const tableNumber = restaurant.tables.find((t) => t.id === call.party.tableId)?.number ?? null;
    // If this visitor was already alerted, their push address is used up and this does nothing.
    afterResponse(() => sendTableReady({ slug, partyId: id, restaurantName: restaurant.name, tableNumber }));
    return json({ party: call.party });
  });
}
