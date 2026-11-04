// Helpers for the API route handlers: consistent JSON responses and friendly errors.

import { checkHostPin } from "./host-pin";
import { getRestaurant } from "./restaurants";
import { updatePartyStatus, type StatusChange, type UpdateResult } from "./store";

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

// Returns an error response for host-only routes when the PIN is missing or wrong.
export function requireHost(request: Request): Response | null {
  const check = checkHostPin(request);
  return check.ok ? null : jsonError(check.error, check.status);
}

type PartyActionOptions = {
  hostOnly: boolean;
  // Only allow the change for parties in this status (e.g. no-show needs "notified").
  onlyFrom?: "waiting" | "notified";
  wrongStatusMessage?: string;
};

// Shared by the notify / seat / remove / no-show (host) and leave (guest) actions.
export function partyAction(change: StatusChange, options: PartyActionOptions) {
  return async (
    request: Request,
    ctx: { params: Promise<{ slug: string; id: string }> },
  ): Promise<Response> =>
    safely(async () => {
      if (options.hostOnly) {
        const denied = requireHost(request);
        if (denied) return denied;
      }

      const { slug, id } = await ctx.params;
      if (!getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

      const result = await updatePartyStatus(slug, id, change, options.onlyFrom);
      if (result.ok) return json({ party: result.party });
      return updateFailure(result.reason, options.wrongStatusMessage);
    });
}

// Friendly error for a party update that didn't go through.
export function updateFailure(
  reason: Exclude<UpdateResult, { ok: true }>["reason"],
  wrongStatusMessage = "That can't be done for this party right now.",
): Response {
  if (reason === "not_found") return jsonError(PARTY_NOT_FOUND, 404);
  if (reason === "wrong_status") return jsonError(wrongStatusMessage, 409);
  if (reason === "busy") return jsonError("This party was just updated by someone else. Please try again.", 409);
  return jsonError("This party is no longer in line.", 409);
}
