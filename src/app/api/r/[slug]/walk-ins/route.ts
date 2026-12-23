import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { estimateWait } from "@/lib/estimate";
import { activeInOrder, currentTurnInterval } from "@/lib/line";
import { validateJoin } from "@/lib/party";
import { getRestaurant } from "@/lib/restaurant-store";
import { ACCESS } from "@/lib/roles";
import { createParty, listParties } from "@/lib/store";

// Host adds a walk-in at the stand (host or owner PIN). Body: { name, size }. Same checks and
// wait quote as a guest joining by phone; joins at the back of the line now, marked walkIn.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/walk-ins">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!await getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.host);
    if (denied) return denied;

    let body: { name?: unknown; size?: unknown };
    try {
      body = await request.json();
    } catch {
      return jsonError("Please enter a name and party size.", 400);
    }

    const problem = validateJoin(body?.name, body?.size);
    if (problem) return jsonError(problem, 400);
    const size = body.size as number;

    const parties = await listParties(slug);
    const position = activeInOrder(parties).length + 1;
    const quote = estimateWait(position, size, currentTurnInterval(parties, Date.now()));

    const party = await createParty(slug, body.name as string, size, quote.mid, Date.now(), true);
    return json({ party }, 201);
  });
}
