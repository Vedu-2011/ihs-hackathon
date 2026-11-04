import { json, jsonError, requireHost, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { getRestaurant } from "@/lib/restaurants";
import { getTableStates, listParties } from "@/lib/store";
import { tableViews } from "@/lib/tables";

// Staff screen polls this (PIN required): every table with its status and who it's held for.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/tables">) {
  return safely(async () => {
    const denied = requireHost(request);
    if (denied) return denied;

    const { slug } = await ctx.params;
    const restaurant = getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const [states, parties] = await Promise.all([getTableStates(restaurant), listParties(slug)]);
    return json({ tables: tableViews(restaurant.tables, states, parties, Date.now()) });
  });
}
