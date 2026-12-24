import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { getLayout } from "@/lib/floor-store";
import { tonightStats } from "@/lib/line";
import { describePreorder } from "@/lib/preorder";
import { ACCESS } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";
import { refreshSampleLine } from "@/lib/sample-line";
import { getTableStates, listParties } from "@/lib/store";
import { tableViews } from "@/lib/tables";
import { lineWithEstimates } from "@/lib/wait";

// Host dashboard polls this (host or owner PIN): everyone in line with estimates and their
// pre-orders (priced on the server), every table and where it stands, plus tonight's stats.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/queue">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.host);
    if (denied) return denied;

    const read = () => Promise.all([listParties(slug), getTableStates(restaurant), getLayout(restaurant)]);
    let [parties, states, layout] = await read();
    if (await refreshSampleLine(restaurant, parties)) [parties, states, layout] = await read();
    const now = Date.now();
    return json({
      parties: lineWithEstimates(parties, restaurant.tables, states, now).map((entry) => ({
        ...entry,
        order: describePreorder(entry.preorder, restaurant.menu),
      })),
      tables: tableViews(restaurant.tables, states, parties, now),
      layout,
      stats: tonightStats(parties, now, restaurant.avgCheckPerPerson, restaurant.menu),
    });
  });
}
