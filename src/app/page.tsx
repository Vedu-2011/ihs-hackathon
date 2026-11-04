import { BarChart3, Clock, UtensilsCrossed } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { JoinQrCode } from "@/components/tabletime/join-qr-code";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME, APP_PITCH } from "@/lib/brand";
import { cn } from "@/lib/utils";

const DEMO_SLUG = "demo";

// Each feature gets its own tint so the row reads as three ideas, not one repeated card.
const FEATURES = [
  {
    icon: Clock,
    title: "Honest wait times",
    text: "Guests scan a QR code, join from their own phone, and watch a live wait range based on how fast tables are really turning.",
    card: "bg-foam",
    badge: "bg-sea-deep text-surface",
  },
  {
    icon: UtensilsCrossed,
    title: "Order while you wait",
    text: "Drinks and starters go to the kitchen before guests sit down, so tables turn faster and waiting turns into sales.",
    card: "bg-coral-tint",
    badge: "bg-coral text-navy",
  },
  {
    icon: BarChart3,
    title: "See what waits cost you",
    text: "Every walkaway is counted and priced, so owners finally see how much revenue long waits are costing them.",
    card: "bg-sand-deep",
    badge: "bg-navy text-surface",
  },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="bg-linear-to-br from-navy to-navy-deep text-surface">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-[1fr_auto] lg:gap-16 lg:pt-16 lg:pb-24">
          <div className="flex flex-col gap-6">
            <p className="font-display text-2xl font-extrabold tracking-tight text-coral">{APP_NAME}</p>
            <h1 className="text-[2.75rem] leading-[1.02] font-extrabold text-surface sm:text-6xl lg:text-7xl">
              The restaurant line, without the guessing.
            </h1>
            <p className="max-w-2xl text-lg leading-relaxed text-sky sm:text-xl">{APP_PITCH}</p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href={`/r/${DEMO_SLUG}/join`} className={cn(buttonVariants(), "h-13 px-7 text-base")}>
                Join the demo line
              </Link>
              <div className="flex gap-2">
                <Link
                  href={`/host/${DEMO_SLUG}`}
                  className={cn(buttonVariants({ variant: "ghost" }), "h-13 flex-1 px-5 text-base text-surface hover:bg-surface/10 hover:text-surface")}
                >
                  Host dashboard
                </Link>
                <Link
                  href={`/insights/${DEMO_SLUG}`}
                  className={cn(buttonVariants({ variant: "ghost" }), "h-13 flex-1 px-5 text-base text-surface hover:bg-surface/10 hover:text-surface")}
                >
                  Owner insights
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface p-6 text-center shadow-lift sm:p-8">
            <p className="font-display text-xl font-bold text-navy">Scan to join the line</p>
            <Suspense fallback={<div className="size-[220px] animate-pulse rounded-2xl bg-foam" />}>
              <JoinQr />
            </Suspense>
            <p className="text-sm text-muted-foreground">No app, no sign-up.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-14 sm:grid-cols-3 sm:px-6 lg:py-20" aria-label="Features">
        {FEATURES.map(({ icon: Icon, title, text, card, badge }) => (
          <div key={title} className={cn("flex flex-col gap-4 rounded-3xl p-7 shadow-soft", card)}>
            <span className={cn("flex size-12 items-center justify-center rounded-full", badge)}>
              <Icon className="size-6" aria-hidden />
            </span>
            <h2 className="text-2xl font-bold">{title}</h2>
            <p className="leading-relaxed text-ink">{text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

// Absolute join URL from the request's own host, so the QR works on localhost, preview
// and production alike. Reads request headers, so it renders at request time (inside Suspense).
async function JoinQr() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = h.get("x-forwarded-proto") ?? (isLocal ? "http" : "https");
  const url = `${proto}://${host}/r/${DEMO_SLUG}/join`;

  return (
    <>
      <div className="rounded-2xl bg-surface p-2">
        <JoinQrCode url={url} size={220} />
      </div>
      <p className="max-w-[260px] rounded-full bg-foam px-3 py-1 font-mono text-sm break-all text-navy">
        {url.replace(/^https?:\/\//, "")}
      </p>
    </>
  );
}
