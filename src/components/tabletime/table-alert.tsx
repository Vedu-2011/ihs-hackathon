"use client";

import { BellRing, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { alertSupport, alertWasOn, turnOnAlert } from "@/lib/table-alert";
import { useGuestLanguage } from "./guest-language";

// "hidden" = alerts aren't set up on this server, or we don't know yet what this phone can do.
type State = "hidden" | "offer" | "add-to-home" | "home-steps" | "working" | "on" | "denied" | "unsupported" | "failed";

export function useTableAlert(slug: string, partyId: string, pushKey: string | null) {
  const { language } = useGuestLanguage();
  const [state, setState] = useState<State>("hidden");

  // After a reload or a language switch, send the subscription again: the alert then speaks the
  // guest's language, and "Alert is on" is only shown when the server really has it.
  useEffect(() => {
    if (!pushKey) return;
    let stale = false;
    async function check(key: string) {
      const next = alertWasOn(partyId) ? await turnOnAlert(slug, partyId, key, language) : alertSupport();
      // A plain language switch must not fold the iPhone steps or clear an error.
      if (!stale) setState((now) => (next === "on" || next === "failed" || now === "hidden" ? next : now));
    }
    void check(pushKey);
    return () => {
      stale = true;
    };
  }, [slug, partyId, pushKey, language]);

  async function turnOn() {
    if (!pushKey) return;
    if (state === "add-to-home") return setState("home-steps");
    setState("working");
    setState(await turnOnAlert(slug, partyId, pushKey, language));
  }

  return { state, turnOn };
}

export function TableAlert({ alert }: { alert: ReturnType<typeof useTableAlert> }) {
  const { t } = useGuestLanguage();
  const { state, turnOn } = alert;
  if (state === "hidden") return null;

  if (state === "denied" || state === "unsupported") {
    return (
      <p role="status" className="w-full rounded-2xl bg-foam px-4 py-3 text-left text-base text-navy">
        {t.alert[state]}
      </p>
    );
  }

  const on = state === "on";
  const Icon = on ? Check : BellRing;
  return (
    <section className="w-full rounded-3xl bg-surface p-5 text-left shadow-soft">
      <div className="flex items-start gap-3" role="status">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-sea-deep text-surface">
          <Icon className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg leading-snug font-bold">{on ? t.alert.onTitle : t.alert.title}</h2>
          <p className="text-sm text-muted-foreground">{on ? t.alert.onBody : t.alert.body}</p>
        </div>
      </div>
      {state === "home-steps" && (
        <div className="mt-4 text-base text-navy">
          <p>{t.alert.iphoneIntro}</p>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5">
            {t.alert.iphoneSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-muted-foreground">{t.alert.iphoneElse}</p>
        </div>
      )}
      {state === "failed" && (
        <p role="alert" className="mt-4 rounded-xl bg-alert-tint px-3 py-2 text-sm text-alert">
          {t.alert.failed}
        </p>
      )}
      {!on && state !== "home-steps" && (
        <Button variant="sea" className="mt-4 h-12 w-full text-base" disabled={state === "working"} onClick={turnOn}>
          {state === "working" ? t.alert.turningOn : t.alert.button}
        </Button>
      )}
    </section>
  );
}
