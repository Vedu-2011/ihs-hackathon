"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Calls `poll` right away and then every `intervalMs`, but only while the tab is
// visible (saves Redis requests and phone battery). Polls again as soon as the
// tab becomes visible. Set `enabled` to false to stop polling. A tick is skipped
// while the previous poll is still running, so slow Wi-Fi can't pile up requests.
export function usePolling(poll: () => Promise<void>, intervalMs: number, enabled = true) {
  const pollRef = useRef(poll);

  useEffect(() => {
    pollRef.current = poll;
  });

  useEffect(() => {
    if (!enabled) return;

    let timer: ReturnType<typeof setInterval> | null = null;
    let running = false;
    const run = () => {
      if (running) return;
      running = true;
      void pollRef.current().finally(() => {
        running = false;
      });
    };

    const start = () => {
      if (timer !== null) return;
      run();
      timer = setInterval(run, intervalMs);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibilityChange = () => (document.hidden ? stop() : start());

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [intervalMs, enabled]);
}

// One failed poll is just a Wi-Fi blip; only after this many in a row do we say so.
export const FAILURES_BEFORE_RECONNECTING = 3;

// Tracks consecutive failed polls. `report(false)` after a failure, `report(true)` after
// a success; `reconnecting` turns on at 3 failures in a row and off on the next success.
export function useReconnecting() {
  const failures = useRef(0);
  const [reconnecting, setReconnecting] = useState(false);
  const report = useCallback((ok: boolean) => {
    failures.current = ok ? 0 : failures.current + 1;
    setReconnecting(failures.current >= FAILURES_BEFORE_RECONNECTING);
  }, []);
  return { reconnecting, report };
}
