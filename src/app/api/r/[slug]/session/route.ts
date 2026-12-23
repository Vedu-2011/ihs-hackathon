import { json, jsonError, RESTAURANT_NOT_FOUND, safely } from "@/lib/api";
import { checkAccess } from "@/lib/pins";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { getRestaurant } from "@/lib/restaurant-store";

const ANY_ROLE: Role[] = ["staff", "host", "owner"];

// PIN screen asks "who is this PIN?" (any valid PIN): returns its role, or a friendly 401.
export async function GET(request: Request, ctx: RouteContext<"/api/r/[slug]/session">) {
  return safely(async () => {
    const { slug } = await ctx.params;
    if (!await getRestaurant(slug)) return jsonError(RESTAURANT_NOT_FOUND, 404);

    const check = checkAccess(request, ANY_ROLE);
    if (!check.ok) return jsonError(check.error, check.status);
    return json({ role: check.role, label: ROLE_LABEL[check.role] });
  });
}
