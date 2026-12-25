import { json, jsonError, RESTAURANT_NOT_FOUND, safely, TOO_FAST } from "@/lib/api";
import { checkRestaurantAccess } from "@/lib/access";
import { ACCESS } from "@/lib/roles";
import { staffTooFast } from "@/lib/request-limits";
import { getRestaurant } from "@/lib/restaurant-store";
import { refreshSampleLine } from "@/lib/sample-line";
import { getTableStates, listParties } from "@/lib/store";
import { tableViews, withoutPartyIds } from "@/lib/tables";

// Staff screen polls this (staff, host or owner PIN): every table with its status and who it's held for.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/tables">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const check = await checkRestaurantAccess(request, slug, ACCESS.staff);
    if (!check.ok) return jsonError(check.error, check.status);
    if (staffTooFast(request, slug)) return jsonError(TOO_FAST, 429);

    const read = () => Promise.all([getTableStates(restaurant), listParties(slug)]);
    let [states, parties] = await read();
    if (await refreshSampleLine(restaurant, parties)) [states, parties] = await read();
    const tables = tableViews(restaurant.tables, states, parties, Date.now());
    // A party's id opens that guest's own page (order, leave the line). Clearing tables doesn't need it.
    return json({ tables: check.role === "staff" ? tables.map(withoutPartyIds) : tables });
  });
}
