import { json, jsonError, PARTY_NOT_FOUND, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { lineWithEstimates, startPositionOf } from "@/lib/line";
import { describePreorder } from "@/lib/preorder";
import { getRestaurant } from "@/lib/restaurants";
import { getParty, listParties } from "@/lib/store";

// Guest status page polls this: the party, its place in line, where it started
// (for the progress bar), its current wait estimate and its pre-order with prices.
export async function GET(_request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    const restaurant = getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const party = await getParty(slug, id);
    if (!party) return jsonError(PARTY_NOT_FOUND, 404);

    const parties = await listParties(slug);
    const entry = lineWithEstimates(parties, Date.now()).find((p) => p.id === party.id);

    return json({
      party,
      position: entry?.position ?? null,
      startPosition: startPositionOf(party, parties),
      estimate: entry?.estimate ?? null,
      order: describePreorder(party.preorder, restaurant.menu),
    });
  });
}
