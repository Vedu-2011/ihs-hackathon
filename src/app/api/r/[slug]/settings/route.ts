import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { readBody } from "@/lib/read-body";
import { checkRestaurantInput, buildMenu, resizeTables, tableCounts } from "@/lib/restaurant-input";
import { getRestaurant, publicRestaurant, updateRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG, type Restaurant } from "@/lib/restaurants";
import { ACCESS } from "@/lib/roles";
import { getTableStates, listParties, pruneTables } from "@/lib/store";
import { busyTableIds, type TableStates } from "@/lib/tables";

const DEMO_READ_ONLY = "The demo restaurant can't be changed. Open your own line at /start.";

// Tables with a party sitting there or still coming to one can't be removed.
async function floorOf(restaurant: Restaurant): Promise<{ states: TableStates; busy: Set<string> }> {
  const states = await getTableStates(restaurant);
  return { states, busy: busyTableIds(states, await listParties(restaurant.slug), new Date().toISOString()) };
}

function settingsOf(restaurant: Restaurant, busy: Set<string>) {
  // The lowest count each size can go to right now.
  const minimums = Object.fromEntries(
    tableCounts(restaurant.tables).map(({ seats }) => [seats, restaurant.tables.filter((t) => t.seats === seats && busy.has(t.id)).length]),
  );
  return {
    name: restaurant.name,
    avgCheckPerPerson: restaurant.avgCheckPerPerson,
    timeZone: restaurant.timeZone,
    tables: tableCounts(restaurant.tables),
    minimums,
    menu: restaurant.menu.map(({ id, name, price, group, description }) => ({ id, name, price, group, description })),
    editable: restaurant.slug !== DEMO_SLUG,
  };
}

// Owner settings (owner PIN only): name, spend per guest, time zone, tables and menu.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/settings">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.owner);
    if (denied) return denied;
    return json(settingsOf(restaurant, (await floorOf(restaurant)).busy));
  });
}

export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/settings">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.owner);
    if (denied) return denied;
    if (slug === DEMO_SLUG) return jsonError(DEMO_READ_ONLY, 403);

    let body: unknown;
    try {
      body = await readBody(request);
    } catch {
      return jsonError("Something's off with that form. Please try again.", 400);
    }
    const input = checkRestaurantInput(body);
    if (!input.ok) return jsonError(input.error, 400);

    const { states, busy } = await floorOf(restaurant);
    const result = await updateRestaurant<string>(slug, (current) => {
      const resized = resizeTables(current.tables, input.value.tables, busy, Object.keys(states));
      if (!resized.ok) return resized.error;
      return {
        ...current,
        name: input.value.name,
        avgCheckPerPerson: input.value.avgCheckPerPerson,
        timeZone: input.value.timeZone,
        tables: resized.tables,
        menu: buildMenu(input.value.menu, current.menu),
      };
    });
    if (!result.ok) {
      if (result.reason === "not_found") return jsonError(RESTAURANT_NOT_FOUND, 404);
      if (result.reason === "busy") return jsonError("Someone else just saved changes. Please try again.", 409);
      return jsonError(result.reason, 409);
    }
    await pruneTables(result.restaurant);
    const saved = publicRestaurant(result.restaurant);
    return json(settingsOf(saved, (await floorOf(saved)).busy));
  });
}
