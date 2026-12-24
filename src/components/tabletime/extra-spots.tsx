"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const BEFORE = 31;

// 31 extra spots in line before the fix, none after. Counted on the same two pretend nights (docs/STRICT-REVIEW.md).
// The 31 fade in once per visit to the page, when they are first seen. Without script, or with less motion asked for, the end state shows.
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
      className={cn(
        "grid sm:grid-cols-[1.75fr_1fr] overflow-hidden rounded-3xl text-lg leading-snug shadow-[0_40px_60px_-30px_rgb(110_40_15/0.7)] lg:rounded-[2.25rem] lg:text-xl",
        className,
      )}
    >
      {/* The dining room's own floor, with the 31 waiting on it. */}
      <div className="flex flex-col justify-between gap-6 bg-coral bg-[image:linear-gradient(200deg,#ff9a7c,transparent_60%),repeating-linear-gradient(#7a24100d_0_18px,transparent_18px_36px)] p-5 pt-6 text-navy sm:p-8 lg:p-10">
        <div className="grid grid-cols-8 gap-x-3 gap-y-3 lg:gap-x-3.5 lg:gap-y-6">
          {Array.from({ length: BEFORE }, (_, i) => (
            <svg
              key={i}
              aria-hidden
              viewBox="0 0 40 44"
              className={cn("w-full transition-opacity duration-300 motion-reduce:transition-none", waiting && "opacity-0")}
              style={{ transitionDelay: `${i * 14}ms` }}
            >
              <circle cx={20} cy={11} r={10} fill="currentColor" />
              <path d="M2 44V40a18 16 0 0 1 36 0v4z" fill="currentColor" />
            </svg>
          ))}
        </div>
        <p>
          <b className="font-semibold">31</b> extra spots before
        </p>
      </div>
      <div className="flex items-end justify-between gap-6 bg-sea-deep p-5 text-surface sm:flex-col sm:items-center sm:p-8 lg:p-10">
        <p className="font-display text-[9.5rem] sm:my-auto leading-[0.74] font-extrabold lg:text-[16rem]">0</p>
        <p>
          <span className="sm:hidden">extra spots </span>now
        </p>
      </div>
    </div>
  );
}
