"use client";

import { BellRing, Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { alertSupport, alertWasOn, turnOnAlert } from "@/lib/table-alert";
import { manifestUrl } from "@/lib/status-links";
import { useGuestLanguage } from "./guest-language";

// "hidden" = alerts aren't set up on this server, or we don't know yet what this phone can do.
type State = "hidden" | "offer" | "add-to-home" | "home-steps" | "working" | "on" | "denied" | "unsupported" | "failed";

export function useTableAlert(slug: string, partyId: string, pushKey: string | null) {
  const { language } = useGuestLanguage();
  const [state, setState] = useState<State>("hidden");

  const wanted = useRef(language);
  const busy = useRef(false);

  // One at a time, and again if the guest switched language meanwhile, so the last choice is the
  // one the server keeps.
  const send = useCallback(async () => {
    if (!pushKey || busy.current) return;
    busy.current = true;
    let sent = wanted.current;
    let result = await turnOnAlert(slug, partyId, pushKey, sent);
    while (result === "on" && wanted.current !== sent) {
      sent = wanted.current;
      result = await turnOnAlert(slug, partyId, pushKey, sent);
    }
    busy.current = false;
    setState(result);
  }, [slug, partyId, pushKey]);

  // After a reload or a language switch, send the subscription again: the alert then speaks the
  // guest's language, and "Alert is on" is only shown when the server really has it.
  useEffect(() => {
    if (!pushKey) return;
    wanted.current = language;
    document.querySelector("link[rel=manifest]")?.setAttribute("href", manifestUrl(slug, partyId, language));
    async function check() {
      if (alertWasOn(partyId)) return send();
      const support = alertSupport();
      // A plain language switch must not fold the iPhone steps or clear an error.
      setState((now) => (now === "hidden" ? support : now));
    }
    void check();
  }, [slug, partyId, pushKey, language, send]);

  function turnOn() {
    if (state === "add-to-home") return setState("home-steps");
    setState("working");
    void send();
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
