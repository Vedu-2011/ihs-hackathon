import { json, jsonError, requireHost, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { lineWithEstimates, tonightStats } from "@/lib/line";
import { describePreorder } from "@/lib/preorder";
import { getRestaurant } from "@/lib/restaurants";
import { listParties } from "@/lib/store";

// Host dashboard polls this (PIN required): everyone in line with estimates and their
// pre-orders (priced on the server), plus tonight's stats.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/queue">) {
  return safely(async () => {
    const denied = requireHost(request);
    if (denied) return denied;

    const { slug } = await ctx.params;
    const restaurant = getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const parties = await listParties(slug);
    const now = Date.now();
    return json({
      parties: lineWithEstimates(parties, now).map((entry) => ({
        ...entry,
        order: describePreorder(entry.preorder, restaurant.menu),
      })),
      stats: tonightStats(parties, now, restaurant.avgCheckPerPerson, restaurant.menu),
    });
  });
}
