import { cn } from "@/lib/utils";

// The guest's own page on a phone, in the app's words and colors: first in line, then green when the host calls.
// `ready` = the green page is on top. "play" fades it in once by itself (the first screen), with the room beside it.
export function HomePhone({ ready, className }: { ready: boolean | "play"; className?: string }) {
  return (
    <div className={cn("rounded-[2.6rem] bg-navy-deep p-2 shadow-[0_2px_3px_rgb(10_30_51/0.3),0_36px_56px_-20px_rgb(10_30_51/0.6)]", className)}>
      <div className="relative flex h-full flex-col overflow-hidden rounded-[2.1rem] bg-navy text-ink">
        <p className="px-5 pt-5 pb-4 font-display text-xl leading-none font-extrabold text-surface">White Crab</p>
        <div className="flex flex-1 flex-col bg-sand p-5 text-lg leading-snug">
          <p>Alex, party of 3</p>
          <p className="mt-4 font-semibold text-navy">You&apos;re</p>
          <p className="-ml-1 font-display text-[7rem] leading-[0.9] lg:text-[10rem] font-extrabold tracking-[-0.06em] text-coral-deep">#1</p>
          <p className="font-semibold text-navy">in line</p>
          <p className="mt-3 font-display text-2xl lg:mt-4 leading-tight font-extrabold tracking-tight text-navy">A table is free now</p>
          <div className="mt-5 flex gap-1.5 lg:mt-7">
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n} className={cn("h-3.5 flex-1 rounded-md", n === 5 ? "bg-coral" : "bg-sand-deep")} />
            ))}
          </div>
          <p className="mt-2 flex justify-between text-[0.9375rem]">
            <span>Joined at #5</span>
            <span className="font-semibold text-navy">You&apos;re next!</span>
          </p>
          <div className="mt-auto rounded-2xl bg-surface p-4 shadow-soft max-lg:hidden">
            <p className="font-display text-xl leading-tight font-extrabold tracking-tight text-navy">Order while you wait</p>
            <p className="mt-1 text-[0.9375rem]">Drinks &amp; starters, cooked as soon as your table is ready</p>
          </div>
        </div>
        <div
          className={cn(
            "called absolute inset-0 flex flex-col items-center justify-center gap-5 bg-sea-deep px-4 text-center text-lg leading-snug text-surface transition-opacity duration-300 motion-reduce:transition-none",
            ready ? "opacity-100" : "opacity-0",
            ready === "play" && "animate-turn-in [animation-delay:1.9s]",
          )}
        >
          <p className="absolute top-5 left-5 font-display text-xl leading-none font-extrabold max-lg:hidden">White Crab</p>
          <p>Alex, party of 3</p>
          <p className="font-display text-[2.5rem] leading-none font-extrabold tracking-tight text-balance">Your table is ready!</p>
          <p className="rounded-xl bg-surface px-5 py-3 font-display text-3xl leading-none font-extrabold text-sea-darker">Table 6</p>
          <p className="text-balance">Please head to the host stand</p>
        </div>
      </div>
    </div>
  );
}
