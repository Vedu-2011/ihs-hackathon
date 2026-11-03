import { json, jsonError, PARTY_NOT_FOUND, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { getRestaurant } from "@/lib/restaurants";
import { getParty, positionOf } from "@/lib/store";

// Guest status page polls this: the party plus its current place in line.
export async function GET(_request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    if (!getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const party = await getParty(slug, id);
    if (!party) return jsonError(PARTY_NOT_FOUND, 404);

    return json({ party, position: await positionOf(party) });
  });
}
