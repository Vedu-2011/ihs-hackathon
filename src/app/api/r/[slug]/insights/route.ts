import { json, jsonError, requireRole, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { computeInsights, insightsWindowStart } from "@/lib/insights";
import { ACCESS } from "@/lib/roles";
import { DEMO_SLUG } from "@/lib/restaurants";
import { getRestaurant } from "@/lib/restaurant-store";
import { sampleWeek } from "@/lib/sample-week";
import { listParties } from "@/lib/store";

// Owner Insights (owner PIN only). On the demo, ?sample=1 (default) adds the generated sample
// week to the live parties from Redis; ?sample=0 is live data only. The sample week is computed
// here in memory and never stored. Every other restaurant only ever sees its own live data.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/insights">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    const restaurant = await getRestaurant(slug);
    if (!restaurant) return jsonError(RESTAURANT_NOT_FOUND, 404);
    const denied = await requireRole(request, slug, ACCESS.owner);
    if (denied) return denied;

    const sampleAllowed = slug === DEMO_SLUG;
    const includeSample = sampleAllowed && new URL(request.url).searchParams.get("sample") !== "0";
    const now = Date.now();
    // The one-tap sample line is made up too, so it isn't live data.
    const live = (await listParties(slug, insightsWindowStart(now, restaurant.timeZone))).filter((p) => !p.sample);
    const sample = includeSample ? sampleWeek(restaurant, now) : [];

    const insights = computeInsights([...sample, ...live], {
      now,
      avgCheckPerPerson: restaurant.avgCheckPerPerson,
      menu: restaurant.menu,
      timeZone: restaurant.timeZone,
    });
    return json({ includeSample, sampleAllowed, insights });
  });
}
