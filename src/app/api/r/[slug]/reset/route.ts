import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { resetLayout } from "@/lib/floor-store";
import { ACCESS } from "@/lib/roles";
import { DEMO_ONLY, DEMO_SLUG } from "@/lib/restaurants";
import { getRestaurant } from "@/lib/restaurant-store";
import { keepLineEmpty } from "@/lib/sample-line";
import { listParties, resetRestaurant, resetTables } from "@/lib/store";

// The demo's owner PIN is public, so anyone can press this while somebody else is trying the demo.
// People who joined this recently keep their spot and their table.
const KEEP_JOINED_MS = 10 * 60_000;

// Host "Reset demo" (owner PIN only): deletes everyone else and puts the other tables back to
// the realistic starting floor, in their default places.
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
    const deleted = await resetRestaurant(slug, Date.now() - KEEP_JOINED_MS);
    await resetLayout(slug);
    if (!(await resetTables(restaurant, await listParties(slug)))) {
      return jsonError("The line was cleared, but the tables were busy. Please press Reset demo again.", 409);
    }
    return json({ deleted });
  });
}
