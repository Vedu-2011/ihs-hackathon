"use client";

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

export type Point = { x: number; y: number }; // viewport pixels

// Less movement than this is a tap, not a drag.
const START_PX = 6;
// Dragging this close to the top or bottom of the window scrolls the page.
const EDGE_PX = 56;
const SCROLL_PX = 10;

// Drag with mouse, pen or finger. `begin` goes on pointerdown; nothing is reported until the
// pointer really moves, so taps and keyboard clicks still work on the same element. Listens on
// the window, so a poll that re-renders or removes the dragged element can't leave a drag stuck.
// `justDragged()` is true in the click that some browsers fire right after a drop or a canceled drag.
export function usePointerDrag<T>(handlers: {
  onMove: (item: T, point: Point) => void;
  onDrop: (item: T, point: Point) => void;
  onCancel: () => void;
}) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const active = useRef<AbortController | null>(null);
  const dropped = useRef(false);

  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );

  const begin = useCallback((event: ReactPointerEvent, item: T) => {
    if (event.button !== 0 || !event.isPrimary || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { pointerId, clientX, clientY } = event;
    let point: Point = { x: clientX, y: clientY };
    let moved = false;
    let frame = 0;

    const stop = () => {
      cancelAnimationFrame(frame);
      controller.abort();
      active.current = null;
    };
    const cancel = () => {
      stop();
      if (moved) latest.current.onCancel();
    };
    // Escape or leaving the window: the button is still down, and letting go makes a click.
    // Swallow that one, however long they hold on.
    const cancelHeld = () => {
      cancel();
      if (!moved) return;
      dropped.current = true;
      const rest = new AbortController();
      const clear = () => {
        rest.abort();
        dropped.current = false;
      };
      window.addEventListener("pointerup", () => setTimeout(clear, 50), { signal: rest.signal, capture: true });
      window.addEventListener("pointerdown", clear, { signal: rest.signal, capture: true });
    };
    const scrollAtEdges = () => {
      const step = point.y < EDGE_PX ? -SCROLL_PX : point.y > window.innerHeight - EDGE_PX ? SCROLL_PX : 0;
      if (step !== 0) {
        const before = window.scrollY;
        window.scrollBy(0, step);
        if (window.scrollY !== before) latest.current.onMove(item, point);
      }
      frame = requestAnimationFrame(scrollAtEdges);
    };

    const { signal } = controller;
    signal.addEventListener("abort", () => cancelAnimationFrame(frame));
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId !== pointerId) return;
        if (!moved && Math.hypot(e.clientX - clientX, e.clientY - clientY) < START_PX) return;
        point = { x: e.clientX, y: e.clientY };
        latest.current.onMove(item, point);
        if (!moved) {
          moved = true;
          frame = requestAnimationFrame(scrollAtEdges);
        }
      },
      { signal },
    );
    window.addEventListener(
      "pointerup",
      (e) => {
        if (e.pointerId !== pointerId) return;
        stop();
        if (!moved) return;
        dropped.current = true;
        setTimeout(() => (dropped.current = false), 50);
        latest.current.onDrop(item, { x: e.clientX, y: e.clientY });
      },
      { signal },
    );
    window.addEventListener("pointercancel", (e) => e.pointerId === pointerId && cancel(), { signal });
    window.addEventListener("blur", cancelHeld, { signal });
    window.addEventListener("keydown", (e) => e.key === "Escape" && cancelHeld(), { signal });
  }, []);

  const justDragged = useCallback(() => dropped.current, []);
  return { begin, justDragged };
}
