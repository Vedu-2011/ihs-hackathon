import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { fireOrder } from "@/lib/food";
import { afterResponse, sendTableReady } from "@/lib/push";
import { readBody } from "@/lib/read-body";
import { ACCESS } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";
import { getParty, getTableStates, listParties, updatePartyStatus, updateTable } from "@/lib/store";
import { notifiedFor, notSeatedAt, waitingIds } from "@/lib/tables";

const GIVEN_AWAY = "This table was just given to someone else. Pick again.";

// Host notifies a waiting party (host or owner PIN). Optional body { tableId } holds that
// table for them ("Notify Alex for Table 5"); without it this is the plain manual Notify.
// The kitchen fires the party's pre-order now, so its food-ready time is set here.
// Only ever the party in the URL (the one the host clicked), never a "better" one.
// Only waiting parties: a repeat notify (e.g. from a stale second host tab) must not
// reset notifiedAt, or the 10-minute no-show warning would keep restarting.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]/notify">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.host);
    if (denied) return denied;

    const body: { tableId?: unknown } | null = await readBody(request).catch(() => null);
    const tableId = typeof body?.tableId === "string" ? body.tableId : null;
    const now = Date.now();
    const parties = await listParties(slug);

    const party = await getParty(slug, id);
    if (!party) return updateFailure("not_found"); // before any table is held for nobody
    // Claim the table first (compare-and-set on the floor), so two hosts can't promise
    // the same table to two parties. Released again below if the notify doesn't go through.
    if (tableId) {
      const table = restaurant.tables.find((t) => t.id === tableId);
      if (!table) return jsonError("We couldn't find that table.", 404);
      const { number } = table;
      if (party.size > table.seats) {
        return jsonError(`Table ${number} seats ${table.seats}, too small for a party of ${party.size}.`, 409);
      }
      const hold = await updateTable(restaurant, tableId, {
        kind: "hold",
        partyId: id,
        notifiedHere: notifiedFor(tableId, parties),
        waiting: waitingIds(parties),
        notSeated: notSeatedAt(tableId, parties),
      });
      if (!hold.ok) {
        if (hold.reason === "not_found") return jsonError("We couldn't find that table.", 404);
        if (hold.reason === "busy") return jsonError("The tables just changed. Please try again.", 409);
        // Held for, or already seated with, another party: the host's screen was a poll behind.
        // Never notify someone else instead; ask the host to pick again.
        const current = (await getTableStates(restaurant))[tableId];
        if (hold.reason === "held" || current?.status === "occupied") return jsonError(GIVEN_AWAY, 409);
        return jsonError(`Table ${number} isn't free right now.`, 409);
      }
    }

    // The kitchen fires the order now; computed on the exact version being saved, so an order
    // the guest changes at the same moment still gets the right ready time.
    const result = await updatePartyStatus(
      slug,
      id,
      { status: "notified", tableId, fireOrder: (latest) => fireOrder(latest.preorder, restaurant.menu, parties, now, id) },
      "waiting",
    );
    // Sent once the host already has their answer, so a slow or broken push can't hold them up.
    const number = restaurant.tables.find((t) => t.id === tableId)?.number ?? null;
    const alertGuest = () =>
      afterResponse(() => sendTableReady({ slug, partyId: id, restaurantName: restaurant.name, tableNumber: number }));
    if (result.ok) {
      alertGuest();
      return json({ party: result.party });
    }
    // Give the table back, unless this party did get notified for it (a second host tab
    // notifying the same party at the same moment must not undo the first one's hold).
    const latest = await getParty(slug, id);
    if (latest?.status === "notified" && (latest.tableId ?? null) === tableId) {
      // Maybe our own save went through and only its answer got lost, so nobody has alerted them.
      // If somebody did, their push address is already used up and this does nothing.
      alertGuest();
    } else if (tableId) {
      await updateTable(restaurant, tableId, { kind: "release", partyId: id });
    }
    return updateFailure(result.reason, "This party was already notified.");
  });
}
