// Helpers for the API route handlers: consistent JSON responses and friendly errors.

import { checkRestaurantAccess } from "./access";
import { guestTooFast, partyTooFast, staffTooFast } from "./request-limits";
import type { Access } from "./roles";
import { getRestaurant } from "./restaurant-store";
import { withoutCommand } from "./safe-error";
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
    console.error("[LineLess] API error:", withoutCommand(error));
    return jsonError(SERVER_ERROR, 500);
  }
}

// Error response when the request's PIN is missing or wrong for THIS restaurant (401), its role
// isn't allowed here (403) or there were too many wrong tries (429); null when it may go ahead.
// `access` is one of ACCESS.staff / host / owner. Call it after the restaurant is known to exist.
export async function requireRole(request: Request, slug: string, access: Access): Promise<Response | null> {
  const check = await checkRestaurantAccess(request, slug, access);
  if (!check.ok) return jsonError(check.error, check.status);
  return staffTooFast(request, slug) ? jsonError(TOO_FAST, 429) : null;
}

export const TOO_FAST = "Too many requests at once. Please wait a minute and try again.";

// For every route that needs no PIN: call it first, before anything is read. 429 when this address (or
// this party's own page, for changes) is asking far more often than real phones do.
export function limitGuest(request: Request, slug: string, partyId?: string): Response | null {
  const tooFast = guestTooFast(request, slug) || (partyId !== undefined && partyTooFast(slug, partyId));
  return tooFast ? jsonError(TOO_FAST, 429) : null;
}

type PartyActionOptions = {
  // Which roles may do this; omitted = guests (no PIN), e.g. "leave".
  access?: Access;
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
      const { slug, id } = await ctx.params;
      const slowDown = options.access ? null : limitGuest(request, slug, id);
      if (slowDown) return slowDown;
      if (!await getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);
      if (options.access) {
        const denied = await requireRole(request, slug, options.access);
        if (denied) return denied;
      }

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
