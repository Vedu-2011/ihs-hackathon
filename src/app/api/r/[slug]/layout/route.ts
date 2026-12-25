import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { checkPlaces } from "@/lib/floor";
import { saveLayout } from "@/lib/floor-store";
import { readBody } from "@/lib/read-body";
import { getRestaurant } from "@/lib/restaurant-store";
import { ACCESS } from "@/lib/roles";

// Host or owner saves the room map. Body { version, places }: `version` is the one the editor
// started from; if someone else saved since, nothing is written and the host decides (409).
// The current room comes with every /queue poll, so there's no GET here.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/layout">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.host);
    if (denied) return denied;

    const body: { version?: unknown; places?: unknown } | null = await readBody(request).catch(() => null);
    const version = body?.version;
    if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
      return jsonError("Something's off with that room. Please try again.", 400);
    }
    const checked = checkPlaces(body?.places, restaurant.tables);
    if (!checked.ok) return jsonError(checked.error, 400);

    const saved = await saveLayout(slug, version, checked.places);
    if (!saved) return jsonError("Someone else changed the room while you were editing.", 409);
    return json({ layout: saved });
  });
}
