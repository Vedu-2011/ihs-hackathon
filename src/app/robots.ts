import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Names no private pages: this file is public, and those pages say "noindex" themselves.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
