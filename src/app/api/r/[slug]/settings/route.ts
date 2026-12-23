import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { checkRestaurantInput, buildMenu, resizeTables, tableCounts } from "@/lib/restaurant-input";
import { getRestaurant, publicRestaurant, updateRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG, type Restaurant } from "@/lib/restaurants";
import { ACCESS } from "@/lib/roles";
import { getTableStates, pruneTables } from "@/lib/store";
import type { TableStates } from "@/lib/tables";

const DEMO_READ_ONLY = "The demo restaurant can't be changed. Open your own line at /start.";

// Tables with a party sitting there or held for one can't be removed.
const busyTableIds = (states: TableStates) =>
  new Set(Object.entries(states).filter(([, s]) => s.status === "occupied" || s.heldFor).map(([id]) => id));

function settingsOf(restaurant: Restaurant, states: TableStates) {
  const busy = busyTableIds(states);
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
    return json(settingsOf(restaurant, await getTableStates(restaurant)));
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
      body = await request.json();
    } catch {
      return jsonError("Something's off with that form. Please try again.", 400);
    }
    const input = checkRestaurantInput(body);
    if (!input.ok) return jsonError(input.error, 400);

    const states = await getTableStates(restaurant);
    const busy = busyTableIds(states);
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
    return json(settingsOf(saved, await getTableStates(saved)));
  });
}
