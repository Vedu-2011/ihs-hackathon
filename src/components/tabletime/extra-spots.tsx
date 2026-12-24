"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const BEFORE = 31;

// 31 extra spots in line before the fix, none after. Counted on the same two pretend nights (docs/STRICT-REVIEW.md).
// The 31 fade in the first time they are seen. Without script, or with less motion asked for, the end state shows.
export function ExtraSpots({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const el = box.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!el || still || el.getBoundingClientRect().top < window.innerHeight) {
      // Next keeps this page's state when you leave, so coming back half way must not leave them hidden.
      setWaiting(false);
      return;
    }
    const seen = new IntersectionObserver(
      ([entry]) => {
        setWaiting(!entry.isIntersecting);
        if (entry.isIntersecting) seen.disconnect();
      },
      { threshold: 0.4 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <div
      ref={box}
      role="img"
      aria-label="Extra spots in line: 31 before the fix, 0 now"
      className={cn("grid grid-cols-[1fr_auto] gap-x-7 gap-y-5 text-lg leading-snug text-navy sm:gap-x-10 lg:text-xl lg:leading-snug", className)}
    >
      <div className="grid grid-cols-8 items-end gap-1.5 sm:gap-2.5 lg:gap-x-3 lg:gap-y-4">
        {Array.from({ length: BEFORE }, (_, i) => (
          <Guest
            key={i}
            className={cn("fill-coral transition-opacity duration-300 motion-reduce:transition-none", waiting && "opacity-0")}
            style={{ transitionDelay: `${i * 14}ms` }}
          />
        ))}
      </div>
      <p className="self-end font-display text-[10rem] leading-[0.74] font-extrabold text-sea-deep lg:text-[17rem]">0</p>
      <p>
        <b className="font-semibold">31</b> extra spots before
      </p>
      <p className="text-center">now</p>
    </div>
  );
}

// One guest: head and shoulders. The class colors the shoulders.
export function Guest({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden viewBox="0 0 44 52" className={cn("w-full", className)} style={style}>
      <path d="M2 52V42a20 16 0 0 1 40 0v10z" />
      <circle cx={22} cy={13} r={12} className="fill-navy" />
    </svg>
  );
}
