import { pushPublicKey } from "@/lib/push";
import { getRestaurant } from "@/lib/restaurant-store";

// One manifest per party, so the Home Screen icon opens this guest's own spot in line. (On iPhone
// the icon doesn't share saved data with Safari, so the link has to carry it.)
export async function GET(_request: Request, ctx: RouteContext<"/r/[slug]/status/[partyId]/manifest.webmanifest">) {
  const { slug, partyId } = await ctx.params;
  const restaurant = pushPublicKey() ? await getRestaurant(slug) : null;
  if (!restaurant) return new Response(null, { status: 404 });
  const url = `/r/${encodeURIComponent(slug)}/status/${encodeURIComponent(partyId)}`;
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
