"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client-api";
import { readHostPin, readHostRole, saveHostPin, subscribeHostPin } from "@/lib/host-session";
import { ROLE_LABEL, WRONG_ROLE, type Access, type Role } from "@/lib/roles";
import { LoadingBlocks } from "./guest-screen";

export const pinHeaders = (pin: string) => ({ "x-host-pin": pin });

// Who can open each screen, in words, for the PIN screen.
const WHO_CAN_OPEN: Record<string, string> = {
  Staff: "Staff, host or owner PIN",
  "Host stand": "Host or owner PIN",
  "Owner insights": "Owner PIN",
  Settings: "Owner PIN",
};

// "a host or owner PIN" / "an owner PIN", for the middle of a sentence.
function neededPin(area: string): string {
  const who = WHO_CAN_OPEN[area];
  if (!who) return "a different PIN";
  const phrase = `${who.charAt(0).toLowerCase()}${who.slice(1)}`;
  return `${/^[aeiou]/.test(phrase) ? "an" : "a"} ${phrase}`;
}

// PIN screen shared by the staff screen, the host stand and Owner Insights. One PIN session
// per tab: signing in on one screen signs you in on the others your role can open.
// `children` gets the PIN, its role and `signOut` (pass a message for the PIN screen).
export function HostGate({
  slug,
  restaurantName,
  area,
  access,
  children,
}: {
  slug: string;
  restaurantName: string;
  area: string;
  access: Access;
  children: (pin: string, role: Role, signOut: (message: string | null) => void) => React.ReactNode;
}) {
  // undefined while rendering on the server (sessionStorage isn't known yet).
  const pin = useSyncExternalStore(subscribeHostPin, () => readHostPin(slug), () => undefined);
  const role = useSyncExternalStore(subscribeHostPin, () => readHostRole(slug), () => undefined);
  const [message, setMessage] = useState<string | null>(null);

  function signOut(next: string | null) {
    setMessage(next);
    saveHostPin(slug, null);
  }

  if (pin === undefined || role === undefined) return <LoadingBlocks label={`Loading ${area.toLowerCase()}…`} />;

  // Not signed in, or a PIN saved before roles existed: ask for a PIN.
  if (pin === null || role === null) {
    return (
      <PinScreen
        slug={slug}
        restaurantName={restaurantName}
        area={area}
        initialError={message}
        onUnlock={(newPin, newRole) => {
          setMessage(null);
          saveHostPin(slug, newPin, newRole);
        }}
      />
    );
  }

  // Signed in, but this role can't open this screen (the server would refuse it too).
  if (!(access as readonly Role[]).includes(role)) {
    return (
      <Frame restaurantName={restaurantName} area={area}>
        <p className="mt-2 text-center text-3xl font-bold text-navy">{WRONG_ROLE}</p>
        <p className="mt-3 text-center text-muted-foreground">
          You&apos;re signed in as <span className="font-semibold text-navy">{ROLE_LABEL[role]}</span>. This screen
          needs {neededPin(area)}.
        </p>
        <Button className="mt-6 h-12 w-full text-base" onClick={() => signOut(null)}>
          Switch PIN
        </Button>
      </Frame>
    );
  }

  return children(pin, role, signOut);
}

// "Signed in as Host · Switch PIN" for the top of each signed-in screen (on navy).
export function SignedInAs({ role, onSwitch }: { role: Role; onSwitch: () => void }) {
  return (
    <p className="flex items-center gap-1.5 text-sm text-sky">
      <span>
        Signed in as <span className="font-semibold text-surface">{ROLE_LABEL[role]}</span>
      </span>
      <span aria-hidden>·</span>
      <button
        type="button"
        onClick={onSwitch}
        className="rounded-full px-2 py-0.5 font-semibold text-coral transition-colors duration-150 hover:bg-surface/10"
      >
        Switch PIN
      </button>
    </p>
  );
}

function Frame({ restaurantName, area, children }: { restaurantName: string; area: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <div className="rounded-3xl bg-surface p-6 shadow-soft sm:p-8">
        <p className="text-center text-sm font-semibold tracking-wide text-coral-deep uppercase">
          {restaurantName} · {area}
        </p>
        {children}
      </div>
    </main>
  );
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
  onUnlock: (pin: string, role: Role) => void;
}) {
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const pin = value.trim();
    if (!pin) {
      setError("Please enter your PIN.");
      return;
    }
    setChecking(true);
    setError(null);
    // Ask the server which role this PIN is (if any).
    const result = await apiRequest<{ role: Role }>(`/api/r/${slug}/session`, { headers: pinHeaders(pin) });
    setChecking(false);
    if (result.ok) {
      onUnlock(pin, result.data.role);
    } else {
      setError(result.error);
      setValue("");
    }
  }

  return (
    <Frame restaurantName={restaurantName} area={area}>
      <h1 className="mt-2 text-center text-3xl font-bold">Enter your PIN</h1>
      <p className="mt-1 text-center text-sm text-muted-foreground">{WHO_CAN_OPEN[area] ?? "Staff, host or owner PIN"}</p>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <label htmlFor="host-pin" className="sr-only">
          PIN
        </label>
        {/* PINs aren't secret here (see CLAUDE.md), so the digits stay visible. */}
        <input
          id="host-pin"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="000000"
          className="h-14 rounded-xl bg-foam px-3 text-center font-display text-2xl tracking-[0.3em] text-navy outline-none transition-shadow duration-150 placeholder:text-muted-foreground/50 focus-visible:ring-3 focus-visible:ring-ring"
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
    </Frame>
  );
}
