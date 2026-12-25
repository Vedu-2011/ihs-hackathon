import { json, jsonError, safely } from "@/lib/api";
import { openRestaurant } from "@/lib/create-restaurant";
import { readBody } from "@/lib/read-body";
import { checkRestaurantInput } from "@/lib/restaurant-input";

// /start: open a new restaurant. Returns its slug and the three PINs (shown once, never again).
export async function POST(request: Request) {
  return safely(async () => {
    let body: unknown;
    try {
      body = await readBody(request);
    } catch {
      return jsonError("Something's off with that form. Please try again.", 400);
    }
    const input = checkRestaurantInput(body);
    if (!input.ok) return jsonError(input.error, 400);

    const result = await openRestaurant(request, input.value);
    if (result.ok) return json({ slug: result.slug, name: result.name, pins: result.pins }, 201);
    if (result.reason === "too_many") {
      return jsonError("You've opened a lot of restaurants today. Please try again tomorrow.", 429);
    }
    if (result.reason === "too_many_today") {
      return jsonError("A lot of restaurants opened today, so this is paused. Please try again tomorrow.", 429);
    }
    return jsonError("We couldn't save that name right now. Please try again.", 503);
  });
}
