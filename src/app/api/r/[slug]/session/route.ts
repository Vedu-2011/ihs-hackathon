import { json, jsonError, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { checkRestaurantAccess, trustedDeviceCookie } from "@/lib/access";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";

const ANY_ROLE: Role[] = ["staff", "host", "owner"];

// PIN screen asks "who is this PIN?" (any valid PIN): returns its role, or a friendly 401.
// A right PIN also marks this device as trusted (see access.ts).
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/session">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!await getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const check = await checkRestaurantAccess(request, slug, ANY_ROLE);
    if (!check.ok) return jsonError(check.error, check.status);
    const response = json({ role: check.role, label: ROLE_LABEL[check.role] });
    // This device used a right PIN: a guest's wrong guesses on the same Wi-Fi won't lock it out.
    const cookie = trustedDeviceCookie(request, slug, check.role, check.hashes);
    if (cookie) response.headers.append("Set-Cookie", cookie);
    return response;
  });
}
