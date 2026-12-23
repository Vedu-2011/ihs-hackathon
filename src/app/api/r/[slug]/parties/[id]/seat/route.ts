import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { isActive } from "@/lib/party";
import { ACCESS } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";
import { getParty, getTableStates, listParties, updatePartyStatus, updateTable } from "@/lib/store";
import { notifiedFor, waitingIds } from "@/lib/tables";

// Host seats a party (host or owner PIN). The table is the one they were notified for; if they
// have none, the host may pick one in the "Which table?" picker (body { tableId }). No table
// at all ("No table / bar seating") is the plain manual Seat. The table is updated FIRST so a
// failure leaves nothing half-done; if seating the party then fails, the table is put back.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]/seat">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.host);
    if (denied) return denied;

    const body: { tableId?: unknown } | null = await request.json().catch(() => null);
    const picked = typeof body?.tableId === "string" ? body.tableId : null;

    const party = await getParty(slug, id);
    const active = party !== null && isActive(party);
    const tableId = active ? (party.tableId ?? picked) : null;
    const table = tableId ? restaurant.tables.find((t) => t.id === tableId) : undefined;
    if (tableId && !table) return jsonError("We couldn't find that table.", 404);

    if (table && party) {
      if (party.size > table.seats) {
        return jsonError(`Table ${table.number} seats ${table.seats}, too small for a party of ${party.size}.`, 409);
      }
      const previous = (await getTableStates(restaurant))[table.id];
      const parties = await listParties(slug);
      const occupied = await updateTable(restaurant, table.id, {
        kind: "seat",
        partyId: id,
        notifiedHere: notifiedFor(table.id, parties),
        waiting: waitingIds(parties),
      });
      if (!occupied.ok) {
        const message =
          occupied.reason === "wrong_status"
            ? `Table ${table.number} isn't free for this party anymore. The screen will refresh.`
            : `Couldn't update Table ${table.number}. Please try again.`;
        return jsonError(message, 409);
      }

      const result = await updatePartyStatus(slug, id, { status: "seated" });
      if (result.ok) return json({ party: result.party });
      // Put the table back only if the party really didn't end up seated: a second host tab
      // seating the same party at the same moment may have succeeded.
      const latest = await getParty(slug, id);
      if (previous && latest?.status !== "seated") {
        await updateTable(restaurant, table.id, { kind: "unseat", partyId: id, previous });
      }
      return updateFailure(result.reason);
    }

    const result = await updatePartyStatus(slug, id, { status: "seated" });
    if (!result.ok) return updateFailure(result.reason);
    return json({ party: result.party });
  });
}
