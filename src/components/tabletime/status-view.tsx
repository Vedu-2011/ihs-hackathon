"use client";

import { useState } from "react";
import { usePolling } from "@/hooks/use-polling";
import { apiRequest } from "@/lib/client-api";
import { isActive, type Party } from "@/lib/party";
import { clearSavedPartyId, loadSavedPartyId } from "@/lib/saved-party";
import { FriendlyMessage, LoadingBlocks } from "./guest-screen";

type StatusData = { party: Party; position: number | null };

const POLL_MS = 2000;

export function StatusView({ slug, partyId }: { slug: string; partyId: string }) {
  const [data, setData] = useState<StatusData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [offline, setOffline] = useState(false);

  // Seated and left are final, so stop polling once we reach them.
  const finished = notFound || (data !== null && !isActive(data.party));

  usePolling(
    async () => {
      const result = await apiRequest<StatusData>(`/api/r/${slug}/parties/${partyId}`);
      if (result.ok) {
        setData(result.data);
        setOffline(false);
      } else if (result.status === 404) {
        setNotFound(true);
        if (loadSavedPartyId(slug) === partyId) clearSavedPartyId(slug);
      } else {
        // Keep showing the last known state; just flag the connection problem.
        setOffline(true);
      }
    },
    POLL_MS,
    !finished,
  );

  if (notFound) {
    return (
      <FriendlyMessage
        title="We couldn't find your spot"
        message="This link may be old, or the host removed this party from the line."
        action={{ href: `/r/${slug}/join`, label: "Join the line" }}
      />
    );
  }

  if (!data) {
    if (offline) {
      return (
        <FriendlyMessage
          title="Can't connect right now"
          message="Check your connection. This page will keep trying automatically."
        />
      );
    }
    return <LoadingBlocks label="Finding your spot in line…" />;
  }

  const { party, position } = data;

  return (
    <div className="flex flex-1 flex-col">
      {party.status === "waiting" && <WaitingState party={party} position={position} />}
      {party.status === "notified" && <ReadyState party={party} />}
      {party.status === "seated" && (
        <FriendlyMessage title="Enjoy your meal!" message={`Thanks for waiting, ${party.name}.`} />
      )}
      {party.status === "left" && (
        <FriendlyMessage
          title="You've left the line"
          message="Changed your mind? You can join again any time."
          action={{ href: `/r/${slug}/join`, label: "Join again" }}
        />
      )}

      {offline && (
        <p role="status" className="mt-6 text-center text-sm text-muted-foreground">
          Reconnecting… your spot is saved.
        </p>
      )}
    </div>
  );
}

function WaitingState({ party, position }: { party: Party; position: number | null }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-8 pt-6 text-center">
      <div>
        <p className="text-lg text-muted-foreground">You&apos;re</p>
        <p className="text-8xl leading-none font-bold tracking-tighter tabular-nums" aria-live="polite">
          #{position ?? "–"}
        </p>
        <p className="mt-2 text-lg text-muted-foreground">in line</p>
      </div>

      {position === 1 && (
        <p className="rounded-full bg-emerald-50 px-4 py-1.5 text-sm font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          You&apos;re next!
        </p>
      )}

      <div className="w-full rounded-xl border bg-card px-4 py-3">
        <p className="font-semibold">{party.name}</p>
        <p className="text-sm text-muted-foreground">Party of {party.size}</p>
      </div>

      <p className="text-sm text-muted-foreground">
        Keep this page open. It updates automatically.
      </p>
    </div>
  );
}

function ReadyState({ party }: { party: Party }) {
  return (
    <div
      role="alert"
      className="-mx-4 -mb-8 flex flex-1 flex-col items-center justify-center gap-4 rounded-t-3xl bg-emerald-600 px-6 py-16 text-center text-white"
    >
      <p className="text-sm font-medium tracking-wide uppercase opacity-90">{party.name}</p>
      <h1 className="text-4xl font-bold tracking-tight">Your table is ready!</h1>
      <p className="text-xl opacity-95">Head to the host stand.</p>
    </div>
  );
}
