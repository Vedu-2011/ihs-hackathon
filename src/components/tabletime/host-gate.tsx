"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client-api";
import { readHostPin, saveHostPin, subscribeHostPin } from "@/lib/host-session";
import { LoadingBlocks } from "./guest-screen";

export const pinHeaders = (pin: string) => ({ "x-host-pin": pin });

// PIN screen shared by the host stand and Owner Insights. Both use the same PIN session,
// so unlocking one unlocks the other in the same tab. `children` gets the PIN and a
// `lock` callback (pass a message to show on the PIN screen, e.g. when the PIN expired).
export function HostGate({
  slug,
  restaurantName,
  area,
  children,
}: {
  slug: string;
  restaurantName: string;
  area: string;
  children: (pin: string, lock: (message: string | null) => void) => React.ReactNode;
}) {
  // undefined while rendering on the server (sessionStorage isn't known yet).
  const pin = useSyncExternalStore(subscribeHostPin, () => readHostPin(slug), () => undefined);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  if (pin === undefined) return <LoadingBlocks label={`Loading ${area.toLowerCase()}…`} />;

  if (pin === null) {
    return (
      <PinScreen
        slug={slug}
        restaurantName={restaurantName}
        area={area}
        initialError={lockMessage}
        onUnlock={(newPin) => {
          setLockMessage(null);
          saveHostPin(slug, newPin);
        }}
      />
    );
  }

  return children(pin, (message) => {
    setLockMessage(message);
    saveHostPin(slug, null);
  });
}

function PinScreen({
  slug,
  restaurantName,
  area,
  initialError,
  onUnlock,
}: {
  slug: string;
  restaurantName: string;
  area: string;
  initialError: string | null;
  onUnlock: (pin: string) => void;
}) {
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const pin = value.trim();
    if (!pin) {
      setError("Please enter the host PIN.");
      return;
    }
    setChecking(true);
    setError(null);
    // Checking the PIN = asking for the queue with it.
    const result = await apiRequest(`/api/r/${slug}/queue`, { headers: pinHeaders(pin) });
    setChecking(false);
    if (result.ok) {
      onUnlock(pin);
    } else {
      setError(result.error);
      setValue("");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <div className="rounded-3xl bg-surface p-6 shadow-soft sm:p-8">
        <p className="text-center text-sm font-semibold tracking-wide text-coral-deep uppercase">
          {restaurantName} · {area}
        </p>
        <h1 className="mt-2 text-center text-3xl font-bold">Enter host PIN</h1>
        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4" noValidate>
          <label htmlFor="host-pin" className="sr-only">
            Host PIN
          </label>
          <input
            id="host-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="••••"
            className="h-14 rounded-xl bg-foam px-3 text-center text-2xl tracking-[0.4em] text-navy outline-none transition-shadow duration-150 placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring"
          />
          {error && (
            <p role="alert" className="rounded-xl bg-alert-tint px-3 py-2 text-center text-sm text-alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={checking} className="h-12 text-base">
            {checking ? "Checking…" : "Unlock"}
          </Button>
        </form>
      </div>
    </main>
  );
}
