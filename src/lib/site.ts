import type { Metadata, ResolvingMetadata } from "next";
import { APP_NAME, SITE_TITLE } from "./brand";

// The live address. Search engines and shared links get this one, also when a page is opened from a preview.
export const SITE_URL = "https://getlineless.vercel.app";

// The pages anyone may find by searching. Every page about one restaurant or one guest is NOT here and says NOINDEX instead.
export const PUBLIC_PAGES = ["/", "/start", "/then-and-now", "/privacy"] as const;

export const NOINDEX = { index: false, follow: false } satisfies Metadata["robots"];

type PublicPage = { path: (typeof PUBLIC_PAGES)[number]; title?: string; description: string };

// The tags of a public page. The canonical link never carries a query, so /privacy?lang=es counts as /privacy.
// A page's own share tags replace the layout's completely, so the share picture is handed on from `parent`.
export async function publicPage({ path, title, description }: PublicPage, parent: ResolvingMetadata): Promise<Metadata> {
  const fullTitle = title ? `${title} · ${APP_NAME}` : SITE_TITLE;
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      siteName: APP_NAME,
      type: "website",
      url: path,
      images: (await parent).openGraph?.images,
    },
    twitter: { card: "summary_large_image", title: fullTitle, description },
  };
}
