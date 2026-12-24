import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { resetLayout } from "@/lib/floor-store";
import { ACCESS } from "@/lib/roles";
import { DEMO_ONLY, DEMO_SLUG } from "@/lib/restaurants";
import { getRestaurant } from "@/lib/restaurant-store";
import { keepLineEmpty } from "@/lib/sample-line";
import { resetRestaurant, resetTables } from "@/lib/store";

// Host "Reset demo" (owner PIN only): deletes every party for this restaurant and puts the
// tables back to the realistic starting floor, in their default places.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/reset">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.owner);
    if (denied) return denied;
    // Sample tools are for the demo only: a real restaurant's line is never wiped or faked.
    if (slug !== DEMO_SLUG) return jsonError(DEMO_ONLY, 403);

    await keepLineEmpty(slug);
    const deleted = await resetRestaurant(slug);
    await resetLayout(slug);
    if (!(await resetTables(restaurant))) {
      return jsonError("The line was cleared, but the tables were busy. Please press Reset demo again.", 409);
    }
    return json({ deleted });
  });
}
