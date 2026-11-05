"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePolling } from "@/hooks/use-polling";
import { postJson, apiRequest } from "@/lib/client-api";
import { estimateWait, formatRange } from "@/lib/estimate";
import {
  isActive,
  MAX_PARTY_SIZE,
  NAME_MAX_LENGTH,
  validateJoin,
  type Party,
} from "@/lib/party";
import { clearSavedPartyId, loadSavedPartyId, savePartyId } from "@/lib/saved-party";
import { cn } from "@/lib/utils";

const SIZES = Array.from({ length: MAX_PARTY_SIZE }, (_, i) => i + 1);
const WAIT_POLL_MS = 5000;

type WaitInfo = { partiesInLine: number; turnIntervalMinutes: number };

export function JoinForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [size, setSize] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A party this phone already joined that is still in line.
  const [savedParty, setSavedParty] = useState<Party | null>(null);
  const [waitInfo, setWaitInfo] = useState<WaitInfo | null>(null);

  // Keep "Current wait" fresh while the guest is filling in the form.
  usePolling(
    async () => {
      const result = await apiRequest<WaitInfo>(`/api/r/${slug}/wait`);
      if (result.ok) setWaitInfo(result.data);
    },
    WAIT_POLL_MS,
    savedParty === null,
  );

  // The new party would go to the back of the line.
  const preview = waitInfo
    ? estimateWait(waitInfo.partiesInLine + 1, size, waitInfo.turnIntervalMinutes)
    : null;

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
    const savedId = loadSavedPartyId(slug);
    if (!savedId) return;
    apiRequest<{ party: Party }>(`/api/r/${slug}/parties/${savedId}`).then((result) => {
      if (result.ok && isActive(result.data.party)) setSavedParty(result.data.party);
      else if (!result.ok && result.status === 404) clearSavedPartyId(slug);
    });
  }, [slug]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validateJoin(name, size);
    if (problem) {
      setError(problem);
      return;
    }

    setSubmitting(true);
    setError(null);
    const result = await postJson<{ party: Party }>(`/api/r/${slug}/parties`, {
      name: name.trim(),
      size,
    });
    if (!result.ok) {
      setError(result.error);
      setSubmitting(false);
      return;
    }
    savePartyId(slug, result.data.party.id);
    // Leave `submitting` on so the button stays disabled until the page changes.
    router.push(`/r/${slug}/status/${result.data.party.id}`);
  }

  if (savedParty) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-3xl font-bold">You&apos;re already in line</h1>
        <p className="text-muted-foreground">
          {savedParty.name} · party of {savedParty.size}
        </p>
        <Link
          href={`/r/${slug}/status/${savedParty.id}`}
          className={cn(buttonVariants(), "mt-4 h-12 w-full text-base")}
        >
          View your spot
        </Link>
        <Button
          variant="ghost"
          className="h-11 w-full text-base"
          onClick={() => {
            clearSavedPartyId(slug);
            setSavedParty(null);
          }}
        >
          Join as a different party
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8" noValidate>
      <div className="text-center">
        <h1 className="text-4xl font-extrabold">Join the line</h1>
        <p className="mt-2 text-muted-foreground">We&apos;ll update this page when your table is ready.</p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="party-name" className="font-semibold text-navy">
          Your name
        </label>
        <input
          id="party-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="given-name"
          placeholder="e.g. Alex"
          className="h-13 rounded-2xl bg-foam px-4 text-base text-navy outline-none transition-shadow duration-150 placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring"
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-3 font-semibold text-navy">Party size</legend>
        <div className="grid grid-cols-4 justify-items-center gap-3">
          {SIZES.map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Party of ${n}`}
              aria-pressed={size === n}
              onClick={() => setSize(n)}
              className={cn(
                "flex size-15 items-center justify-center rounded-full font-display text-2xl font-bold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-95",
                size === n
                  ? "bg-coral text-navy shadow-soft"
                  : "bg-foam text-navy hover:bg-sea-tint",
              )}
            >
              {n}
            </button>
          ))}
        </div>
        {/* The chosen size, spelled out, so nobody joins as the wrong size by accident. */}
        <p className="mt-3 text-center text-lg text-navy" aria-live="polite">
          Joining as a <span className="font-display font-extrabold">party of {size}</span>
        </p>
      </fieldset>

      <div className="rounded-2xl bg-surface px-4 py-4 text-center shadow-soft" aria-live="polite">
        {preview && waitInfo ? (
          <>
            <p className="font-display text-xl font-bold text-navy">Current wait: {formatRange(preview)}</p>
            <p className="text-sm text-muted-foreground">
              {waitInfo.partiesInLine === 0
                ? "No one is ahead of you."
                : `${waitInfo.partiesInLine} ${waitInfo.partiesInLine === 1 ? "party" : "parties"} ahead of you.`}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Checking the current wait…</p>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-alert-tint px-3 py-2 text-sm text-alert">
          {error}
        </p>
      )}

      <Button type="submit" disabled={submitting} className="h-13 text-lg">
        {submitting ? "Joining…" : "Join the line"}
      </Button>
    </form>
  );
}
