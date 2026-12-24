import { json, jsonError, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { getRestaurant } from "@/lib/restaurant-store";
import { refreshSampleLine } from "@/lib/sample-line";
import { getTableStates, listParties } from "@/lib/store";
import { waitInfo } from "@/lib/wait";

// Open to guests: what the join page needs to show "Current wait" before joining.
// The page computes the range itself (lib/wait) so it updates instantly when
// the party size changes. No names or other party details are exposed here.
export async function GET(_request: Request, ctx: RouteContext<"/api/r/[slug]/wait">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const read = () => Promise.all([listParties(slug), getTableStates(restaurant)]);
    let [parties, states] = await read();
    if (await refreshSampleLine(restaurant, parties)) [parties, states] = await read();
    return json(waitInfo(parties, restaurant.tables, states, Date.now()));
  });
}
