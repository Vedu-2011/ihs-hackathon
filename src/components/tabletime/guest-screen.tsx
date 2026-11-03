import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

// Phone-first wrapper for the guest pages (join + status).
export function GuestScreen({
  restaurantName,
  children,
}: {
  restaurantName?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8">
      {restaurantName && (
        <p className="text-center text-sm font-medium tracking-wide text-muted-foreground uppercase">
          {restaurantName}
        </p>
      )}
      <div className="flex flex-1 flex-col pt-6">{children}</div>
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
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="max-w-xs text-muted-foreground">{message}</p>
      {action && (
        <Link href={action.href} className={buttonVariants({ className: "mt-4 h-12 px-6 text-base" })}>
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
      <div className="h-24 w-32 animate-pulse rounded-2xl bg-muted" />
      <div className="h-5 w-48 animate-pulse rounded-md bg-muted" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
