// Helpers for the API route handlers: consistent JSON responses and friendly errors.

import { getRestaurant } from "./restaurants";
import { updatePartyStatus, type StatusChange } from "./store";

// Live data: never let a browser or CDN cache these responses.
export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonError(message: string, status: number): Response {
  return json({ error: message }, status);
}

export const RESTAURANT_NOT_FOUND = "We couldn't find that restaurant. Check the link and try again.";
export const PARTY_NOT_FOUND = "We couldn't find that party. It may have been removed from the line.";
const SERVER_ERROR = "Something went wrong on our end. Please try again in a moment.";

// Runs a handler and turns any unexpected error into a friendly 500.
export async function safely(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    console.error("[TableTime] API error:", error);
    return jsonError(SERVER_ERROR, 500);
  }
}

// Shared by the notify / seat / remove host actions.
export function hostAction(change: StatusChange) {
  return async (
    _request: Request,
    ctx: { params: Promise<{ slug: string; id: string }> },
  ): Promise<Response> =>
    safely(async () => {
      const { slug, id } = await ctx.params;
      if (!getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

      const result = await updatePartyStatus(slug, id, change);
      if (!result.ok && result.reason === "not_found") return jsonError(PARTY_NOT_FOUND, 404);
      if (!result.ok) return jsonError("This party is no longer in line.", 409);
      return json({ party: result.party });
    });
}
