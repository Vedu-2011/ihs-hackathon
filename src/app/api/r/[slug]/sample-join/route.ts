import { json, jsonError, limitGuest, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { readBody } from "@/lib/read-body";
import { getRestaurant } from "@/lib/restaurant-store";
import { DEMO_ONLY, DEMO_SLUG } from "@/lib/restaurants";
import { joinSampleLine } from "@/lib/sample-line";

// Home page "Join the sample line": one tap, no name to type. Body: { partyId? } = the spot this
// phone already has. No PIN, so it's demo only and limited per visitor.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/sample-join">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const slowDown = limitGuest(request, slug);
    if (slowDown) return slowDown;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    if (slug !== DEMO_SLUG) return jsonError(DEMO_ONLY, 403);

    const body: { partyId?: unknown } | null = await readBody(request).catch(() => null);
    const saved = typeof body?.partyId === "string" ? body.partyId : null;
    const result = await joinSampleLine(request, restaurant, saved);
    if (!result.ok) return jsonError("That's a lot of sample spots from one place. Please try again in an hour.", 429);
    return json({ party: result.party }, result.created ? 201 : 200);
  });
}
