"use client";

import { HostGate } from "@/components/tabletime/host-gate";
import { ACCESS } from "@/lib/roles";
import { SettingsForm } from "./settings-form";

// Owner PIN first, then the settings form.
export function SettingsScreen({ slug, restaurantName }: { slug: string; restaurantName: string }) {
  return (
    <HostGate slug={slug} restaurantName={restaurantName} area="Settings" access={ACCESS.owner}>
      {(pin, _role, signOut) => (
        <main id="content" tabIndex={-1} className="outline-none mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:py-12">
          <SettingsForm slug={slug} pin={pin} onLock={signOut} />
        </main>
      )}
    </HostGate>
  );
}
