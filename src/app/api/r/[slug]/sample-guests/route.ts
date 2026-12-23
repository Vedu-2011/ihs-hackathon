import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { ACCESS } from "@/lib/roles";
import { DEMO_ONLY, DEMO_SLUG } from "@/lib/restaurants";
import { getRestaurant } from "@/lib/restaurant-store";
import { SAMPLE_GUESTS } from "@/lib/sample-guests";
import { addSampleGuests } from "@/lib/sample-line";

// Host "Add sample guests" (owner PIN only): adds 4 waiting parties, oldest first, each
// quoted like a real join. Reset demo removes them like any other party.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/sample-guests">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.owner);
    if (denied) return denied;
    // Sample tools are for the demo only: a real restaurant's line is never wiped or faked.
    if (slug !== DEMO_SLUG) return jsonError(DEMO_ONLY, 403);

    return json({ added: await addSampleGuests(restaurant, SAMPLE_GUESTS) }, 201);
  });
}
