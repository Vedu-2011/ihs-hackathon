import { endJoinBurst } from "@/lib/access";
import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { readBody } from "@/lib/read-body";
import { getRestaurant } from "@/lib/restaurant-store";
import { DEMO_SLUG } from "@/lib/restaurants";
import { ACCESS } from "@/lib/roles";
import { updatePartyStatus } from "@/lib/store";

const MAX_IDS = 200;
const AT_ONCE = 10;
const isId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9]{1,40}$/.test(id);

// Takes a batch of made-up parties out of the line, picked by the host. Only parties still waiting:
// somebody the host has already called is never swept up. Not counted as walkaways, like Remove.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/remove-parties">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!(await getRestaurant(slug))) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.host);
    if (denied) return denied;
    // Everyone has the demo's PINs, so nobody gets to clear its line in one go. Reset demo is for that.
    if (slug === DEMO_SLUG) return jsonError("The demo's line is cleared with Reset demo.", 403);

    const body = (await readBody(request).catch(() => null)) as { ids?: unknown } | null;
    const ids = Array.isArray(body?.ids) ? body.ids : [];
    if (ids.length === 0 || ids.length > MAX_IDS || !ids.every(isId)) {
      return jsonError(`Pick between 1 and ${MAX_IDS} parties to remove.`, 400);
    }

    const picked = [...new Set(ids)];
    let removed = 0;
    for (let i = 0; i < picked.length; i += AT_ONCE) {
      const results = await Promise.all(
        picked.slice(i, i + AT_ONCE).map((id) => updatePartyStatus(slug, id, { status: "left", leftReason: "removed" }, "waiting")),
      );
      removed += results.filter((r) => r.ok).length;
    }
    // Room for real guests again right away.
    if (removed > 0) await endJoinBurst(slug);
    return json({ removed });
  });
}
