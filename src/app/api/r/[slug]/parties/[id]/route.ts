import { json, jsonError, limitGuest, PARTY_NOT_FOUND, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { foodEtaMinutes } from "@/lib/food";
import { startPositionOf } from "@/lib/line";
import { describePreorder } from "@/lib/preorder";
import { getRestaurant } from "@/lib/restaurant-store";
import { refreshSampleLine } from "@/lib/sample-line";
import { getParty, getTableStates, listParties } from "@/lib/store";
import { biggestTable, lineWithEstimates } from "@/lib/wait";

// Guest status page polls this: the party, its place in line, where it started
// (for the progress bar), its current wait estimate, its pre-order with prices, the table
// it was called to (if any) and its food timing. `biggestTable` is set only when no table seats the party.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    const slowDown = limitGuest(request, slug);
    if (slowDown) return slowDown;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const read = () => Promise.all([getParty(slug, id), listParties(slug), getTableStates(restaurant)]);
    let [party, parties, states] = await read();
    if (party && (await refreshSampleLine(restaurant, parties))) [party, parties, states] = await read();
    if (!party) return jsonError(PARTY_NOT_FOUND, 404);

    const now = Date.now();
    const entry = lineWithEstimates(parties, restaurant.tables, states, now).find((p) => p.id === party.id);
    const biggest = biggestTable(restaurant.tables);
    const table = restaurant.tables.find((t) => t.id === party.tableId) ?? null;

    return json({
      party,
      position: entry?.position ?? null,
      startPosition: startPositionOf(party, parties),
      estimate: entry?.estimate ?? null,
      overBy: entry?.overBy ?? null,
      biggestTable: party.size > biggest ? biggest : null,
      order: describePreorder(party.preorder, restaurant.menu),
      table: table && { id: table.id, number: table.number, seats: table.seats },
      food: {
        // Once fired (at Notify): when it'll be ready. Before that: how long it would take
        // if the kitchen started it right now.
        readyAt: party.foodReadyAt ?? null,
        cookMinutes: foodEtaMinutes(party.preorder, restaurant.menu, parties, now, party.id),
      },
    });
  });
}
