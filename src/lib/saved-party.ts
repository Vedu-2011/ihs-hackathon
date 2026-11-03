// Remembers which party this phone joined, so reopening the join page can offer
// "view your spot". localStorage can throw (private mode, blocked storage), so
// every access is wrapped and failure just means "nothing saved".

const key = (slug: string) => `tabletime:${slug}:partyId`;

export function loadSavedPartyId(slug: string): string | null {
  try {
    return window.localStorage.getItem(key(slug));
  } catch {
    return null;
  }
}

export function savePartyId(slug: string, partyId: string): void {
  try {
    window.localStorage.setItem(key(slug), partyId);
  } catch {
    // Not critical: the guest can still use the status page link.
  }
}

export function clearSavedPartyId(slug: string): void {
  try {
    window.localStorage.removeItem(key(slug));
  } catch {
    // Ignore.
  }
}
