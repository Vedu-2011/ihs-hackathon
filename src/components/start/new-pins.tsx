"use client";

import { useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/tabletime/confirm-dialog";
import { pinHeaders } from "@/components/tabletime/host-gate";
import { apiRequest, type ApiResult } from "@/lib/client-api";
import { ROLE_LABEL, type Role } from "@/lib/roles";

const ORDER: Role[] = ["host", "staff", "owner"];

// Settings: swap a PIN that got out for a new one. The new one is shown here once, like at the start.
export function NewPins({
  slug,
  pin,
  onOwnerPin,
  onFailure,
}: {
  slug: string;
  pin: string;
  // This tab stays signed in, with the new PIN.
  onOwnerPin: (pin: string) => void;
  // True when the screen has been locked instead (this PIN no longer works).
  onFailure: (result: Extract<ApiResult<unknown>, { ok: false }>) => boolean;
}) {
  const [asking, setAsking] = useState<Role | null>(null);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<Partial<Record<Role, string>>>({});
  const [error, setError] = useState<string | null>(null);

  // Next.js keeps a page alive after leaving it: the new PINs are not there on the way back.
  useLayoutEffect(
    () => () => {
      setFresh({});
      setAsking(null);
    },
    [],
  );

  async function change(role: Role) {
    setBusy(true);
    setError(null);
    const result = await apiRequest<{ role: Role; pin: string }>(`/api/r/${slug}/pins`, {
      method: "POST",
      headers: { ...pinHeaders(pin), "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    setBusy(false);
    setAsking(null);
    if (result.ok) {
      setFresh((old) => ({ ...old, [role]: result.data.pin }));
      if (role === "owner") onOwnerPin(result.data.pin);
    } else if (result.status === 0) {
      // It may have been saved with only the answer lost, and then nobody has seen the new PIN.
      setError(
        role === "owner"
          ? "The answer got lost on the way. Reload this page: if your owner PIN still works, nothing changed."
          : `The answer got lost on the way. Get a new ${ROLE_LABEL[role].toLowerCase()} PIN again to be sure you have the right one.`,
      );
    } else if (!onFailure(result)) {
      setError(result.error);
    }
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="pins-title">
      <div>
        <h2 id="pins-title" className="text-2xl font-bold text-navy">PINs</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          If someone has a PIN they shouldn&apos;t, get a new one. The old one stops working right away on every device.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {ORDER.map((role) => (
          <li key={role} className="flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-lg bg-foam px-4 py-2">
            <span className="font-semibold text-navy">{ROLE_LABEL[role]}</span>
            <Button type="button" variant="secondary" className="h-11" disabled={busy} onClick={() => setAsking(role)}>
              New {ROLE_LABEL[role].toLowerCase()} PIN
            </Button>
          </li>
        ))}
      </ul>
      {ORDER.some((role) => fresh[role]) && (
        <div role="status" className="flex flex-col gap-4 rounded-2xl bg-navy p-5 text-surface sm:p-6">
          <p className="text-sky">Write this down now. For your safety it&apos;s only shown once.</p>
          <dl className="flex flex-col gap-4">
            {ORDER.filter((role) => fresh[role]).map((role) => (
              <div key={role} className="flex flex-wrap items-center justify-between gap-3">
                <dt className="font-semibold">New {ROLE_LABEL[role].toLowerCase()} PIN</dt>
                <dd className="font-display text-4xl font-extrabold tracking-[0.04em] text-coral tabular-nums" data-testid={`new-pin-${role}`}>
                  {fresh[role]}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-alert-tint px-4 py-3 text-sm font-medium text-alert">{error}</p>}
      <ConfirmDialog
        open={asking !== null}
        title={asking ? `New ${ROLE_LABEL[asking].toLowerCase()} PIN?` : ""}
        message="The old PIN stops working right away, so everyone who uses it needs the new one."
        confirmLabel="Yes, change it"
        busy={busy}
        onConfirm={() => asking && void change(asking)}
        onCancel={() => setAsking(null)}
      />
    </section>
  );
}
