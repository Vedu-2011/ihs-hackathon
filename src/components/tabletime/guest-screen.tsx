import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { GuestFooter } from "./guest-footer";

// Phone-first wrapper for the guest pages (join + status): a navy band with the
// restaurant's name, then the page on sand.
export function GuestScreen({
  restaurantName,
  headerAction,
  note,
  children,
}: {
  restaurantName?: string;
  // Sits at the right end of the band (the guest pages put the language switch here).
  headerAction?: React.ReactNode;
  // A quiet strip under the band ("Sample line at a made-up restaurant.").
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="group/screen flex w-full flex-1 flex-col">
      {restaurantName && (
        <div className="bg-navy">
          <div className={cn("mx-auto flex max-w-md items-center gap-2.5 px-4", headerAction ? "py-2.5" : "py-4")}>
            <p className="min-w-0 font-display text-xl font-bold tracking-tight text-surface">{restaurantName}</p>
            {/* The "table ready" screen covers this band and has its own switch. */}
            {headerAction && (
              <div className="ml-auto group-has-data-table-ready/screen:invisible">{headerAction}</div>
            )}
          </div>
        </div>
      )}
      {note && (
        <div className="bg-sand-deep">
          <p className="mx-auto max-w-md px-4 py-2 text-sm text-navy">{note}</p>
        </div>
      )}
      <div id="content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-8 pb-10 outline-none">{children}</div>
      {/* The "table ready" screen covers this too. */}
      <div className="group-has-data-table-ready/screen:invisible">
        <GuestFooter />
      </div>
    </main>
  );
}

// Friendly full-screen message for missing restaurants / parties.
export function FriendlyMessage({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-start gap-4 pt-[12vh]">
      <h1 className="text-5xl leading-none font-extrabold text-balance">{title}</h1>
      <p className="max-w-sm text-lg text-ink">{message}</p>
      {action && (
        <Link href={action.href} className={cn(buttonVariants(), "mt-3 h-13 px-6 text-lg")}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

// The words, then quiet blocks in the shape of the page (a big number, then lines), shown while the first poll is in flight.
export function LoadingBlocks({ label }: { label: string }) {
  return (
    <div className="flex flex-1 flex-col gap-4" role="status" aria-live="polite">
      <p className="text-muted-foreground">{label}</p>
      <div className="h-32 w-44 rounded-2xl bg-sand-deep" />
      <div className="h-9 w-56 rounded-md bg-sand-deep" />
      <div className="mt-4 h-4 w-full rounded-md bg-sand-deep" />
      <div className="h-20 w-full rounded-2xl bg-sand-deep" />
    </div>
  );
}
