import { json, jsonError, limitGuest, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { describePreorder, validatePreorder } from "@/lib/preorder";
import { readBody } from "@/lib/read-body";
import { getRestaurant } from "@/lib/restaurant-store";
import { setPreorder } from "@/lib/store";

// Guest sends (or replaces) their pre-order. Body: { items: [{ itemId, qty }] }.
// Prices and the total come from the menu here, never from the browser.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]/preorder">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    const slowDown = limitGuest(request, slug, id);
    if (slowDown) return slowDown;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    let body: { items?: unknown };
    try {
      body = await readBody(request);
    } catch {
      return jsonError("Please send your order as a list of items.", 400);
    }

    const check = validatePreorder(body?.items, restaurant.menu);
    if (!check.ok) return jsonError(check.error, 400);

    const result = await setPreorder(slug, id, check.items);
    if (!result.ok) {
      return updateFailure(result.reason, "Your table is ready, so the order can't be changed now.");
    }
    return json({ party: result.party, order: describePreorder(result.party.preorder, restaurant.menu) });
  });
}
