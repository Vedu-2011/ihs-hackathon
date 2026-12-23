"use client";

import { Check, Copy, Printer } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";
import { saveHostPin } from "@/lib/host-session";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { cn } from "@/lib/utils";
import type { Opened } from "./start-wizard";

const PIN_ORDER: Role[] = ["host", "staff", "owner"];
const PIN_USE: Record<Role, string> = {
  host: "Host stand: the line and seating",
  staff: "Staff: mark tables clean",
  owner: "Owner: everything, plus insights and settings",
};

const noop = () => () => {};

// After /start: the join link, and the three PINs shown this one time with a "saved them" step.
export function StartDone({ opened }: { opened: Opened }) {
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const joinPath = `/r/${opened.slug}/join`;
  const joinUrl = `${origin}${joinPath}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function confirmSaved(checked: boolean) {
    setSaved(checked);
    // Signs this tab in as the owner, so "Open the host stand" works right away.
    if (checked) saveHostPin(opened.slug, opened.pins.owner, "owner");
  }

  return (
    <div className="flex flex-col gap-7">
      <div>
        <p className="font-semibold text-sea-deep">You&apos;re open</p>
        <h1 className="mt-1 text-4xl leading-tight font-extrabold break-words text-navy">{opened.name} has a line</h1>
      </div>

      <section className="flex flex-col gap-2" aria-label="Join link">
        <p className="font-semibold text-navy">Guests join here</p>
        <div className="flex items-center gap-2 rounded-2xl bg-foam p-2 pl-4">
          <span className="min-w-0 flex-1 truncate font-mono text-sm text-navy" data-testid="join-url">
            {joinUrl.replace(/^https?:\/\//, "")}
          </span>
          <button
            type="button"
            onClick={copy}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-surface px-3 text-sm font-semibold text-navy shadow-soft"
          >
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-3xl bg-navy p-5 text-surface shadow-lift" aria-label="Your PINs">
        <div>
          <h2 className="text-2xl font-bold">Your PINs</h2>
          <p className="mt-1 text-sky">Write these down now. For your safety we only show them once.</p>
        </div>
        <dl className="flex flex-col gap-2">
          {PIN_ORDER.map((role) => (
            <div key={role} className="flex items-center justify-between gap-3 rounded-2xl bg-surface/10 px-4 py-3">
              <div className="min-w-0">
                <dt className="font-semibold">{ROLE_LABEL[role]}</dt>
                <dd className="text-sm text-sky">{PIN_USE[role]}</dd>
              </div>
              <dd className="font-mono text-2xl font-bold tracking-[0.15em] text-coral tabular-nums" data-testid={`pin-${role}`}>
                {opened.pins[role]}
              </dd>
            </div>
          ))}
        </dl>
        <label className="mt-1 flex cursor-pointer items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-navy">
          <input
            type="checkbox"
            checked={saved}
            onChange={(e) => confirmSaved(e.target.checked)}
            className="size-5 accent-coral"
          />
          <span className="font-semibold">I wrote down my PINs</span>
        </label>
      </section>

      {saved ? (
        <section className="flex flex-col gap-3" aria-label="Next steps">
          <Link href={`/host/${opened.slug}`} className={cn(buttonVariants(), "h-13 text-lg")}>
            Open the host stand
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/sign/${opened.slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-12 gap-2 text-base")}>
              <Printer className="size-4" aria-hidden /> Print QR sign
            </Link>
            <Link href={joinPath} className={cn(buttonVariants({ variant: "outline" }), "h-12 text-base")}>
              Try joining
            </Link>
            <Link href={`/staff/${opened.slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-12 text-base")}>
              Staff screen
            </Link>
            <Link href={`/settings/${opened.slug}`} className={cn(buttonVariants({ variant: "outline" }), "h-12 text-base")}>
              Settings
            </Link>
          </div>
        </section>
      ) : (
        <p className="text-center text-sm text-muted-foreground">Tick the box once your PINs are somewhere safe.</p>
      )}
    </div>
  );
}
