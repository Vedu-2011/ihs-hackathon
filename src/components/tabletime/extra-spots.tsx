"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const BEFORE = 31;

// 31 extra spots in line before the fix, none after. Counted on the same two pretend nights (docs/STRICT-REVIEW.md).
// The 31 fade out of the line the first time they are seen. Without script or motion, the end state shows.
export function ExtraSpots({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || el.getBoundingClientRect().top < window.innerHeight) return;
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
      className={cn("grid items-end gap-8 sm:grid-cols-[1fr_auto] sm:gap-12", className)}
    >
      <div>
        <div className="grid grid-cols-8 gap-x-1.5 gap-y-3 sm:gap-x-3">
          {Array.from({ length: BEFORE }, (_, i) => (
            <svg
              key={i}
              viewBox="0 0 40 44"
              className={cn("w-full transition-opacity duration-300 motion-reduce:transition-none", waiting && "opacity-0")}
              style={{ transitionDelay: `${i * 14}ms` }}
            >
              <circle cx={20} cy={11} r={10} className="fill-coral" />
              <path d="M2 44c0-13 7-20 18-20s18 7 18 20z" className="fill-coral" />
            </svg>
          ))}
        </div>
        <p className="mt-5 text-lg text-navy lg:text-xl">
          <b className="font-semibold">31</b> before the fix
        </p>
      </div>
      <div className="sm:text-right">
        <p className="font-display text-[10rem] leading-[0.74] font-extrabold text-sea-deep lg:text-[17rem]">0</p>
        <p className="mt-5 text-lg text-navy lg:text-xl">extra spots now</p>
      </div>
    </div>
  );
}
