import { json, jsonError, requireHost, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { getRestaurant } from "@/lib/restaurants";
import { resetRestaurant } from "@/lib/store";

// Host "Reset demo" (PIN required): deletes every party for this restaurant.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/reset">) {
  return safely(async () => {
    const denied = requireHost(request);
    if (denied) return denied;

    const { slug } = await ctx.params;
    if (!getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    return json({ deleted: await resetRestaurant(slug) });
  });
}
