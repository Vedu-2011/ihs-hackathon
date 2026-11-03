import { json, jsonError, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { validateJoin } from "@/lib/party";
import { getRestaurant } from "@/lib/restaurants";
import { createParty } from "@/lib/store";

// Guest joins the line. Body: { name, size }
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    let body: { name?: unknown; size?: unknown };
    try {
      body = await request.json();
    } catch {
      return jsonError("Please enter your name and party size.", 400);
    }

    const problem = validateJoin(body?.name, body?.size);
    if (problem) return jsonError(problem, 400);

    const party = await createParty(slug, body.name as string, body.size as number);
    return json({ party }, 201);
  });
}
