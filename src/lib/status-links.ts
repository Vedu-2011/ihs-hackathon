// Links to a guest's own status page that carry their language, for places that open it without
// their cookies: the Home Screen icon and the "table ready" alert.

import type { Language } from "./i18n/language";

const statusPath = (slug: string, partyId: string) =>
  `/r/${encodeURIComponent(slug)}/status/${encodeURIComponent(partyId)}`;

export const statusUrl = (slug: string, partyId: string, language: Language) =>
  `${statusPath(slug, partyId)}?lang=${language}`;

export const manifestUrl = (slug: string, partyId: string, language: Language) =>
  `${statusPath(slug, partyId)}/manifest.webmanifest?lang=${language}`;
