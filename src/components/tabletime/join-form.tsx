"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { postJson, apiRequest } from "@/lib/client-api";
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

export function JoinForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [size, setSize] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A party this phone already joined that is still in line.
  const [savedParty, setSavedParty] = useState<Party | null>(null);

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
        <h1 className="text-2xl font-bold tracking-tight">You&apos;re already in line</h1>
        <p className="text-muted-foreground">
          {savedParty.name} · party of {savedParty.size}
        </p>
        <Link
          href={`/r/${slug}/status/${savedParty.id}`}
          className={buttonVariants({ className: "mt-4 h-12 w-full text-base" })}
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
        <h1 className="text-3xl font-bold tracking-tight">Join the line</h1>
        <p className="mt-2 text-muted-foreground">We&apos;ll update this page when your table is ready.</p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="party-name" className="font-medium">
          Your name
        </label>
        <input
          id="party-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="given-name"
          placeholder="e.g. Alex"
          className="h-12 rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">Party size</legend>
        <div className="grid grid-cols-4 gap-2">
          {SIZES.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={size === n}
              onClick={() => setSize(n)}
              className={cn(
                "h-14 rounded-lg border text-lg font-semibold transition-colors",
                size === n
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-background hover:bg-muted",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={submitting} className="h-12 text-base">
        {submitting ? "Joining…" : "Join the line"}
      </Button>
    </form>
  );
}
