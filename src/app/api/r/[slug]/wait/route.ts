import { json, jsonError, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { activeInOrder, currentTurnInterval } from "@/lib/line";
import { getRestaurant } from "@/lib/restaurant-store";
import { listParties } from "@/lib/store";

// Open to guests: what the join page needs to show "Current wait" before joining.
// The page computes the range itself (lib/estimate) so it updates instantly when
// the party size changes. No names or other party details are exposed here.
export async function GET(_request: Request, ctx: RouteContext<"/api/r/[slug]/wait">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!await getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const parties = await listParties(slug);
    return json({
      partiesInLine: activeInOrder(parties).length,
      turnIntervalMinutes: currentTurnInterval(parties, Date.now()),
    });
  });
}
