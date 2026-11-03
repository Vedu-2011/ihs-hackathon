"use client";

import { useEffect, useRef } from "react";

// Calls `poll` right away and then every `intervalMs`, but only while the tab is
// visible (saves Redis requests and phone battery). Polls again as soon as the
// tab becomes visible. Set `enabled` to false to stop polling.
export function usePolling(poll: () => Promise<void>, intervalMs: number, enabled = true) {
  const pollRef = useRef(poll);

  useEffect(() => {
    pollRef.current = poll;
  });

  useEffect(() => {
    if (!enabled) return;

    let timer: ReturnType<typeof setInterval> | null = null;
    const run = () => void pollRef.current();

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
