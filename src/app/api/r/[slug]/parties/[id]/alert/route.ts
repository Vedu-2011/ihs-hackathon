import { json, jsonError, limitGuest, RESTAURANT_NOT_FOUND, safely, updateFailure } from "@/lib/api";
import { isLanguage } from "@/lib/i18n/language";
import { checkSubscription, pushPublicKey } from "@/lib/push";
import { readBody } from "@/lib/read-body";
import { getRestaurant } from "@/lib/restaurant-store";
import { savePushTarget } from "@/lib/store";

// Guest turns on the "table ready" alert for their party (no PIN, like the other guest actions).
// Body: { subscription, language }. The answer never contains the subscription.
export async function POST(request: Request, ctx: RouteContext<"/api/r/[slug]/parties/[id]/alert">) {
  return safely(async () => {
    const { slug, id } = await ctx.params;
    const slowDown = limitGuest(request, slug, id);
    if (slowDown) return slowDown;
    if (!(await getRestaurant(slug))) return jsonError(RESTAURANT_NOT_FOUND, 404);
    if (!pushPublicKey()) return jsonError("Alerts aren't set up here.", 503);

    const body: { subscription?: unknown; language?: unknown } | null = await readBody(request).catch(() => null);
    const subscription = checkSubscription(body?.subscription);
    if (!subscription) return jsonError("This browser's alerts aren't supported.", 400);
    const language = isLanguage(body?.language) ? body.language : "en";

    const result = await savePushTarget(slug, id, { ...subscription, language });
    if (result !== "saved") return updateFailure(result, "Your table is ready.");
    return json({ ok: true });
  });
}
