import { isLanguage } from "@/lib/i18n/language";
import { pushPublicKey } from "@/lib/push";
import { getRestaurant } from "@/lib/restaurant-store";
import { statusUrl } from "@/lib/status-links";

// One manifest per party, so the Home Screen icon opens this guest's own spot in line. (On iPhone
// the icon doesn't share saved data with Safari, so the link has to carry the spot and the language.)
export async function GET(request: Request, ctx: RouteContext<"/r/[slug]/status/[partyId]/manifest.webmanifest">) {
  const { slug, partyId } = await ctx.params;
  const restaurant = pushPublicKey() ? await getRestaurant(slug) : null;
  if (!restaurant) return new Response(null, { status: 404 });
  const lang = new URL(request.url).searchParams.get("lang");
  const url = statusUrl(slug, partyId, isLanguage(lang) ? lang : "en");
  const manifest = {
    id: url,
    start_url: url,
    scope: "/",
    name: restaurant.name,
    short_name: restaurant.name,
    display: "standalone",
    // --sand and --navy from globals.css (a manifest can't read CSS variables).
    background_color: "#fbf7f2",
    theme_color: "#0f2a44",
    icons: [{ src: "/apple-icon", sizes: "180x180", type: "image/png" }],
  };
  return Response.json(manifest, {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" },
  });
}
