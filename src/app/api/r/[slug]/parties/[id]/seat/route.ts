import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { isActive } from "@/lib/party";
import { readBody } from "@/lib/read-body";
import { ACCESS } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";
import { getParty, getTableStates, listParties, updatePartyStatus, updateTable } from "@/lib/store";
import { notifiedFor, notSeatedAt, waitingIds } from "@/lib/tables";

const alreadyTold = (table: number) => `This party was already told Table ${table}. Seat them there.`;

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

    const body: { tableId?: unknown } | null = await readBody(request).catch(() => null);
    const picked = typeof body?.tableId === "string" ? body.tableId : null;

    const party = await getParty(slug, id);
    // Asked again after a lost answer, or by a second host: they already sit where this host wants them.
    if (party?.status === "seated" && (!picked || picked === party.tableId)) return json({ party });
    const active = party !== null && isActive(party);
    const told = active ? (party.tableId ?? null) : null;
    // The owner removed the table they were told (a settings save that raced the Notify): that
    // promise can't be kept, so they can be seated anywhere, or with no table.
    const goneTableId = told && !restaurant.tables.some((t) => t.id === told) ? told : undefined;
    const tableId = active ? (goneTableId ? picked : (told ?? picked)) : null;
    const table = tableId ? restaurant.tables.find((t) => t.id === tableId) : undefined;
    if (tableId && !table) return jsonError("We couldn't find that table.", 404);

    // Another host already promised them a different table: say so instead of seating them there.
    if (picked && table && picked !== table.id) {
      return jsonError(alreadyTold(table.number), 409);
    }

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
        notSeated: notSeatedAt(table.id, parties),
      });
      if (!occupied.ok) {
        const message =
          occupied.reason === "wrong_status"
            ? `Table ${table.number} isn't free for this party anymore. The screen will refresh.`
            : `Couldn't update Table ${table.number}. Please try again.`;
        return jsonError(message, 409);
      }

      const result = await updatePartyStatus(slug, id, { status: "seated", tableId: table.id, goneTableId });
      if (result.ok) return json({ party: result.party });
      // Put the table back unless the party did end up seated HERE: a second host tab may have
      // seated them at this same table (keep it) or at another one (this table is empty again).
      const latest = await getParty(slug, id);
      if (latest?.status === "seated" && latest.tableId === table.id) return json({ party: latest });
      if (previous) {
        await updateTable(restaurant, table.id, { kind: "unseat", partyId: id, previous });
      }
      const told = latest?.status === "notified" && restaurant.tables.find((t) => t.id === latest.tableId);
      if (told && told.id !== table.id) return jsonError(alreadyTold(told.number), 409);
      return updateFailure(result.reason);
    }

    const result = await updatePartyStatus(slug, id, { status: "seated", goneTableId });
    if (!result.ok) return updateFailure(result.reason);
    return json({ party: result.party });
  });
}
