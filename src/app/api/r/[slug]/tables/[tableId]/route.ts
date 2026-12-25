import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { readBody } from "@/lib/read-body";
import { ACCESS } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";
import { updateTable } from "@/lib/store";

const ACTIONS = { "guests-left": "Guests left", clean: "Mark clean" } as const;

// Staff screen (staff, host or owner PIN). Body { action }: "guests-left" (occupied → cleaning) or
// "clean" (cleaning → available).
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/tables/[tableId]">) {
  return safely(async () => {
    const { slug, tableId } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.staff);
    if (denied) return denied;

    const body: { action?: unknown } | null = await readBody(request).catch(() => null);
    const action = body?.action;
    if (action !== "guests-left" && action !== "clean") {
      return jsonError("Choose “Guests left” or “Mark clean”.", 400);
    }

    const result = await updateTable(restaurant, tableId, { kind: action });
    if (result.ok) return json({ ok: true });
    if (result.reason === "not_found") return jsonError("We couldn't find that table.", 404);
    if (result.reason === "busy") return jsonError("Someone just updated this table. Please try again.", 409);
    const number = restaurant.tables.find((t) => t.id === tableId)?.number;
    return jsonError(`“${ACTIONS[action]}” doesn't apply to Table ${number} right now. The screen will refresh.`, 409);
  });
}
