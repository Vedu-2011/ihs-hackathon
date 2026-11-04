import { Shell } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Phone-first wrapper for the guest pages (join + status): a navy band with the
// restaurant's name, then the page on sand.
export function GuestScreen({
  restaurantName,
  children,
}: {
  restaurantName?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex w-full flex-1 flex-col">
      {restaurantName && (
        <div className="bg-navy">
          <div className="mx-auto flex max-w-md items-center justify-center gap-2.5 px-4 py-4">
            <span className="flex size-8 items-center justify-center rounded-full bg-coral text-navy">
              <Shell className="size-4.5" aria-hidden />
            </span>
            <p className="font-display text-xl font-bold tracking-tight text-surface">{restaurantName}</p>
          </div>
        </div>
      )}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-8 pb-10">{children}</div>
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
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="max-w-xs text-muted-foreground">{message}</p>
      {action && (
        <Link href={action.href} className={cn(buttonVariants(), "mt-4 h-12 px-6 text-base")}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

// Grey placeholder blocks shown while the first poll is in flight.
export function LoadingBlocks({ label }: { label: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-4 pt-10" role="status" aria-live="polite">
      <div className="size-36 animate-pulse rounded-full bg-sand-deep" />
      <div className="h-6 w-48 animate-pulse rounded-full bg-sand-deep" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
