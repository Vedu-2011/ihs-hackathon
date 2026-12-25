import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { validateJoin } from "@/lib/party";
import { readBody } from "@/lib/read-body";
import { getRestaurant } from "@/lib/restaurant-store";
import { ACCESS } from "@/lib/roles";
import { getTableStates, joinLine, listParties, partyIdFor } from "@/lib/store";
import { quoteFor, waitInfo } from "@/lib/wait";

// Host adds a walk-in at the stand (host or owner PIN). Body: { name, size, tryId }. Same checks and
// wait quote as a guest joining by phone; joins at the back of the line now, marked walkIn.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/walk-ins">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.host);
    if (denied) return denied;

    let body: { name?: unknown; size?: unknown; tryId?: unknown };
    try {
      body = await readBody(request);
    } catch {
      return jsonError("Please enter a name and party size.", 400);
    }

    const problem = validateJoin(body?.name, body?.size);
    if (problem) return jsonError(problem, 400);
    const size = body.size as number;

    const [parties, states] = await Promise.all([listParties(slug), getTableStates(restaurant)]);
    // Asking again after a lost answer: that party must not count as ahead of itself.
    const id = partyIdFor(slug, body.tryId, body.name as string);
    const quote = quoteFor(waitInfo(parties.filter((p) => p.id !== id), restaurant.tables, states, Date.now()), size);

    const party = await joinLine(slug, id, body.name as string, size, quote, true);
    return json({ party }, 201);
  });
}
