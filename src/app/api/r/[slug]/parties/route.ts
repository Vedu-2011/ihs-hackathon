import { mayJoin, TOO_MANY_JOINS } from "@/lib/access";
import { json, jsonError, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { estimateWait } from "@/lib/estimate";
import { activeInOrder, currentTurnInterval } from "@/lib/line";
import { validateJoin } from "@/lib/party";
import { getRestaurant } from "@/lib/restaurant-store";
import { createParty, listParties } from "@/lib/store";

// Guest joins the line. Body: { name, size }
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!await getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    let body: { name?: unknown; size?: unknown };
    try {
      body = await request.json();
    } catch {
      return jsonError("Please enter your name and party size.", 400);
    }

    const problem = validateJoin(body?.name, body?.size);
    if (problem) return jsonError(problem, 400);
    const size = body.size as number;
    if (!(await mayJoin(request, slug))) return jsonError(TOO_MANY_JOINS, 429);

    // Quote the same estimate the join page showed: new party goes to the back of the line.
    const parties = await listParties(slug);
    const position = activeInOrder(parties).length + 1;
    const quote = estimateWait(position, size, currentTurnInterval(parties, Date.now()));

    const party = await createParty(slug, body.name as string, size, quote.mid);
    return json({ party }, 201);
  });
}
