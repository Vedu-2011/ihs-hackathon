"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/client-api";
import type { Party } from "@/lib/party";
import { DEMO_SLUG } from "@/lib/restaurants";
import { loadSavedPartyId, savePartyId } from "@/lib/saved-party";

// One tap: a real spot in the made-up restaurant's line, then straight to the page that shows it.
// Someone who already has a spot goes back to that one.
export function SampleLineButton() {
  const router = useRouter();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Next.js keeps this page alive when it's left, so coming back must find a working button.
  useLayoutEffect(() => {
    return () => {
      setJoining(false);
      setError(null);
    };
  }, []);

  async function join() {
    setJoining(true);
    setError(null);
    const result = await postJson<{ party: Party }>(`/api/r/${DEMO_SLUG}/sample-join`, {
      partyId: loadSavedPartyId(DEMO_SLUG),
    });
    if (!result.ok) {
      setError(result.error);
      setJoining(false);
      return;
    }
    savePartyId(DEMO_SLUG, result.data.party.id);
    router.push(`/r/${DEMO_SLUG}/status/${result.data.party.id}`);
  }

  return (
    <div className="flex flex-col gap-3">
      <Button className="h-14 w-full rounded-xl px-7 text-lg sm:w-fit lg:text-xl" disabled={joining} onClick={join}>
        {joining ? "Getting your spot…" : "Join the sample line"}
      </Button>
      {error && (
        <p role="alert" className="max-w-sm rounded-lg bg-alert-tint px-3 py-2 text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
