import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { ACCESS } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";
import { refreshSampleLine } from "@/lib/sample-line";
import { getTableStates, listParties } from "@/lib/store";
import { tableViews } from "@/lib/tables";

// Staff screen polls this (staff, host or owner PIN): every table with its status and who it's held for.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/tables">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.staff);
    if (denied) return denied;

    const read = () => Promise.all([getTableStates(restaurant), listParties(slug)]);
    let [states, parties] = await read();
    if (await refreshSampleLine(restaurant, parties)) [states, parties] = await read();
    return json({ tables: tableViews(restaurant.tables, states, parties, Date.now()) });
  });
}
