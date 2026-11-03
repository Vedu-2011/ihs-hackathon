import { json, jsonError, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { getRestaurant } from "@/lib/restaurants";
import { listActiveParties } from "@/lib/store";

// Host dashboard polls this: everyone still in line, in line order.
export async function GET(_request: Request, ctx: RouteContext<"/api/r/[slug]/queue">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    return json({ parties: await listActiveParties(slug) });
  });
}
