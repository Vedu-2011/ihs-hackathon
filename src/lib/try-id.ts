// One random id per try at joining. Sent again when the answer got lost, so the server can tell
// "asking again" from "another party" (see partyIdFor in store.ts).

export function newTryId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const key = (slug: string) => `tabletime:${slug}:joining`;
// Later than this, it's somebody joining again and not the same try.
const SAME_TRY_MS = 15 * 60_000;

// The try this phone has under way, kept through a reload. Storage can be blocked: then `current` still holds it.
export function joinTryId(slug: string, current: string | null): string {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key(slug)) ?? "null") as { id: string; at: number } | null;
    if (saved && Date.now() - saved.at < SAME_TRY_MS) return saved.id;
    const id = current && !saved ? current : newTryId();
    window.localStorage.setItem(key(slug), JSON.stringify({ id, at: Date.now() }));
    return id;
  } catch {
    return current ?? newTryId();
  }
}

export function clearJoinTry(slug: string): void {
  try {
    window.localStorage.removeItem(key(slug));
  } catch {
    // Ignore.
  }
}
