import { joinProblem } from "@/lib/access";
import { json, jsonError, limitGuest, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { validateJoin } from "@/lib/party";
import { readBody } from "@/lib/read-body";
import { getRestaurant } from "@/lib/restaurant-store";
import { getTableStates, joinLine, listParties, partyIdFor } from "@/lib/store";
import { quoteFor, waitInfo } from "@/lib/wait";

// Guest joins the line. Body: { name, size, tryId }. The same tryId and name twice is one party.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const slowDown = limitGuest(request, slug);
    if (slowDown) return slowDown;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    let body: { name?: unknown; size?: unknown; tryId?: unknown };
    try {
      body = await readBody(request);
    } catch {
      return jsonError("Please enter your name and party size.", 400);
    }

    const problem = validateJoin(body?.name, body?.size);
    if (problem) return jsonError(problem, 400);
    const size = body.size as number;
    const tooMany = await joinProblem(request, slug);
    if (tooMany) return jsonError(tooMany, 429);

    // Quote the same estimate the join page showed: new party goes to the back of the line.
    const [parties, states] = await Promise.all([listParties(slug), getTableStates(restaurant)]);
    // Asking again after a lost answer: that party must not count as ahead of itself.
    const id = partyIdFor(slug, body.tryId, body.name as string);
    const quote = quoteFor(waitInfo(parties.filter((p) => p.id !== id), restaurant.tables, states, Date.now()), size);

    const party = await joinLine(slug, id, body.name as string, size, quote);
    return json({ party }, 201);
  });
}
