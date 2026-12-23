import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { ACCESS } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";
import { resetRestaurant, resetTables } from "@/lib/store";

// Host "Reset demo" (owner PIN only): deletes every party for this restaurant and puts the
// tables back to the realistic starting floor.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/reset">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.owner);
    if (denied) return denied;

    const deleted = await resetRestaurant(slug);
    if (!(await resetTables(restaurant))) {
      return jsonError("The line was cleared, but the tables were busy. Please press Reset demo again.", 409);
    }
    return json({ deleted });
  });
}
