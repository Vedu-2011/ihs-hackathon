import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { estimateWait } from "@/lib/estimate";
import { activeInOrder, currentTurnInterval } from "@/lib/line";
import { validatePreorder } from "@/lib/preorder";
import { ACCESS } from "@/lib/roles";
import { DEMO_ONLY, DEMO_SLUG } from "@/lib/restaurants";
import { getRestaurant } from "@/lib/restaurant-store";
import { SAMPLE_GUESTS } from "@/lib/sample-guests";
import { createParty, listParties, setPreorder } from "@/lib/store";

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

    const now = Date.now();
    let added = 0;
    for (const guest of SAMPLE_GUESTS) {
      const parties = await listParties(slug);
      const position = activeInOrder(parties).length + 1;
      const quote = estimateWait(position, guest.size, currentTurnInterval(parties, now));
      const party = await createParty(slug, guest.name, guest.size, quote.mid, now - guest.minutesAgo * 60_000);
      added++;
      if (guest.preorder) {
        // Same checks as a guest's own order, so sample data can never hold an invalid order.
        const check = validatePreorder(guest.preorder, restaurant.menu);
        if (check.ok) await setPreorder(slug, party.id, check.items);
      }
    }
    return json({ added }, 201);
  });
}
