"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePolling } from "@/hooks/use-polling";
import { apiRequest, isConnectionProblem, OFFLINE_MESSAGE, postJson } from "@/lib/client-api";
import { guestError } from "@/lib/i18n/guest-text";
import {
  isActive,
  MAX_PARTY_SIZE,
  NAME_MAX_UNITS,
  validateJoin,
  type Party,
} from "@/lib/party";
import { clearSavedPartyId, loadSavedPartyId, savePartyId } from "@/lib/saved-party";
import { clearJoinTry, joinTryId } from "@/lib/try-id";
import { cn } from "@/lib/utils";
import { quoteFor, type WaitInfo } from "@/lib/wait";
import { useGuestLanguage } from "./guest-language";

const SIZES = Array.from({ length: MAX_PARTY_SIZE }, (_, i) => i + 1);
const WAIT_POLL_MS = 5000;

export function JoinForm({ slug }: { slug: string }) {
  const router = useRouter();
  const { language, t } = useGuestLanguage();
  const [name, setName] = useState("");
  const [size, setSize] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  // Kept as sent (English) and translated when shown, so it follows the language switch.
  const [error, setError] = useState<string | null>(null);
  // A party this phone already joined that is still in line.
  const [savedParty, setSavedParty] = useState<Party | null>(null);
  // The spot this phone saved, until the server has said whether it is still in line.
  const unchecked = useRef<string | null>(null);
  const looking = useRef<{ id: string; answer: Promise<"in line" | "free" | "unknown"> } | null>(null);
  const tryId = useRef<string | null>(null);
  const [waitInfo, setWaitInfo] = useState<WaitInfo | null>(null);

  // Is this phone already in line? "unknown" when the server can't be reached.
  // One look at a time per spot: everyone who asks meanwhile gets the same answer, so a slow second
  // one can't come in late and undo what the guest did since.
  const checkSavedSpot = useCallback((): Promise<"in line" | "free" | "unknown"> => {
    const savedId = unchecked.current;
    if (!savedId) return Promise.resolve("free");
    if (looking.current?.id === savedId) return looking.current.answer;
    const look = async () => {
      const result = await apiRequest<{ party: Party }>(`/api/r/${slug}/parties/${savedId}`);
      if (looking.current?.id === savedId) looking.current = null;
      if (isConnectionProblem(result)) return "unknown";
      if (!result.ok && result.status === 404 && loadSavedPartyId(slug) === savedId) clearSavedPartyId(slug);
      // The page moved on to another spot meanwhile: that one still has to be looked at.
      if (unchecked.current !== savedId) return "unknown";
      unchecked.current = null;
      if (!result.ok || !isActive(result.data.party)) return "free";
      setSavedParty(result.data.party);
      setSubmitting(false);
      return "in line";
    };
    const answer = look();
    looking.current = { id: savedId, answer };
    return answer;
  }, [slug]);

  // Keep "Current wait" fresh while the guest is filling in the form.
  usePolling(
    async () => {
      const result = await apiRequest<WaitInfo>(`/api/r/${slug}/wait`);
      if (result.ok) setWaitInfo(result.data);
      // On a bad network the first look for a saved spot can fail: keep asking.
      await checkSavedSpot();
    },
    WAIT_POLL_MS,
    savedParty === null,
  );

  // The new party would go to the back of the line. Null once we know the room = no table seats them.
  const preview = waitInfo ? quoteFor(waitInfo, size) : null;

  // Next.js keeps visited pages alive (hidden) instead of unmounting them, so a guest
  // coming back via "Join again" would see the old name and a stuck "Joining…" button.
  // Reset the form whenever this page is hidden.
  useLayoutEffect(() => {
    return () => {
      setName("");
      setSubmitting(false);
      setError(null);
      setSavedParty(null);
    };
  }, []);

  useEffect(() => {
    unchecked.current = loadSavedPartyId(slug);
    void checkSavedSpot();
  }, [slug, checkSavedSpot]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validateJoin(name, size);
    if (problem) {
      setError(problem);
      return;
    }

    setSubmitting(true);
    setError(null);
    // Never offer a second place to someone who may already have one.
    // Another tab may have joined since this page opened, so look at what is saved now.
    unchecked.current = loadSavedPartyId(slug) ?? unchecked.current;
    const spot = await checkSavedSpot();
    if (spot === "unknown") {
      setError(OFFLINE_MESSAGE);
      setSubmitting(false);
    }
    if (spot !== "free") return;
    tryId.current = joinTryId(slug, tryId.current);
    const result = await postJson<{ party: Party }>(`/api/r/${slug}/parties`, {
      name: name.trim(),
      size,
      tryId: tryId.current,
    });
    if (!result.ok) {
      setError(result.error);
      setSubmitting(false);
      return;
    }
    savePartyId(slug, result.data.party.id);
    clearJoinTry(slug);
    tryId.current = null;
    // Leave `submitting` on so the button stays disabled until the page changes.
    router.push(`/r/${slug}/status/${result.data.party.id}`);
  }

  if (savedParty) {
    return (
      <div className="flex flex-1 flex-col items-start gap-4 pt-[12vh]">
        <h1 className="text-5xl leading-none font-extrabold text-balance">{t.join.alreadyInLine}</h1>
        <p className="text-lg">
          {savedParty.name}, {t.partyOfInline(savedParty.size)}
        </p>
        <Link
          href={`/r/${slug}/status/${savedParty.id}`}
          className={cn(buttonVariants(), "mt-3 h-13 w-full text-lg")}
        >
          {t.join.viewSpot}
        </Link>
        <Button
          variant="ghost"
          className="h-11 w-full text-base"
          onClick={() => {
            clearSavedPartyId(slug);
            setSavedParty(null);
          }}
        >
          {t.join.joinAsOther}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8" noValidate>
      <div>
        <h1 className="text-5xl leading-none font-extrabold">{t.joinLine}</h1>
        {/* What a guest decides on comes first: how long, and how many are ahead. */}
        <div className="mt-4 min-h-14" aria-live="polite">
          {waitInfo ? (
            <>
              <p className="font-display text-2xl font-bold text-coral-deep">
                {preview ? t.join.currentWait(preview) : t.join.tooBig(waitInfo.biggestTable)}
              </p>
              <p>{t.join.partiesAhead(waitInfo.partiesInLine)}</p>
            </>
          ) : (
            <p className="text-muted-foreground">{t.join.checkingWait}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="party-name" className="font-semibold text-navy">
          {t.join.nameLabel}
        </label>
        <input
          id="party-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX_UNITS}
          autoComplete="given-name"
          placeholder={t.join.namePlaceholder}
          className="h-13 rounded-lg bg-foam inset-shadow-[0_-2px_0_0_var(--muted-ink)] px-4 text-lg text-navy outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring"
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-3 font-semibold text-navy">{t.join.sizeLabel}</legend>
        <div className="grid grid-cols-4 gap-2">
          {SIZES.map((n) => (
            <button
              key={n}
              type="button"
              aria-label={t.partyOf(n)}
              aria-pressed={size === n}
              onClick={() => setSize(n)}
              className={cn(
                "flex h-14 items-center justify-center rounded-lg font-display text-2xl font-bold transition-colors duration-150 ease-out active:opacity-80",
                size === n
                  ? "bg-coral text-navy"
                  : "bg-foam text-navy hover:bg-sand-deep",
              )}
            >
              {n}
            </button>
          ))}
        </div>
        {/* The chosen size, spelled out, so nobody joins as the wrong size by accident. */}
        <p className="mt-3 text-lg text-navy" aria-live="polite">
          {t.join.joiningAs} <span className="font-display font-extrabold">{t.partyOfInline(size)}</span>
        </p>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg bg-alert-tint px-3 py-2 text-sm text-alert">
          {guestError(error, language)}
        </p>
      )}

      <div className="flex flex-col gap-3">
        <Button type="submit" disabled={submitting} className="h-14 text-lg">
          {submitting ? t.join.joining : t.joinLine}
        </Button>
        <p className="text-muted-foreground">{t.join.intro}</p>
      </div>
    </form>
  );
}
