import { BarChart3, Clock, UtensilsCrossed } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { JoinQrCode } from "@/components/tabletime/join-qr-code";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME, APP_PITCH } from "@/lib/brand";
import { cn } from "@/lib/utils";

const DEMO_SLUG = "demo";

const FEATURES = [
  {
    icon: Clock,
    title: "Honest wait times",
    text: "Guests scan a QR code, join from their own phone, and watch a live wait range based on how fast tables are really turning.",
  },
  {
    icon: UtensilsCrossed,
    title: "Order while you wait",
    text: "Drinks and starters go to the kitchen before guests sit down, so tables turn faster and waiting turns into sales.",
  },
  {
    icon: BarChart3,
    title: "See what waits cost you",
    text: "Every walkaway is counted and priced, so owners finally see how much revenue long waits are costing them.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 py-10 sm:px-6 lg:gap-20 lg:py-16">
      <section className="grid items-center gap-10 lg:grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-6">
          <p className="w-fit rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            {APP_NAME}
          </p>
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            The restaurant line, without the guessing.
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground sm:text-xl">{APP_PITCH}</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href={`/r/${DEMO_SLUG}/join`}
              className={cn(buttonVariants(), "h-12 px-6 text-base")}
            >
              Join the demo line
            </Link>
            <div className="flex gap-2">
              <Link href={`/host/${DEMO_SLUG}`} className={cn(buttonVariants({ variant: "outline" }), "h-12 flex-1 px-5 text-base")}>
                Host dashboard
              </Link>
              <Link href={`/insights/${DEMO_SLUG}`} className={cn(buttonVariants({ variant: "outline" }), "h-12 flex-1 px-5 text-base")}>
                Owner insights
              </Link>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
          <p className="text-lg font-semibold">Scan to join the line</p>
          <Suspense fallback={<div className="size-[220px] animate-pulse rounded-lg bg-muted" />}>
            <JoinQr />
          </Suspense>
          <p className="text-sm text-muted-foreground">No app, no sign-up.</p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Features">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex flex-col gap-3 rounded-xl border bg-card p-6">
            <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Icon className="size-5" aria-hidden />
            </span>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="text-muted-foreground">{text}</p>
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
      <div className="rounded-xl bg-white p-4">
        <JoinQrCode url={url} size={220} />
      </div>
      <p className="max-w-[260px] font-mono text-sm break-all">{url.replace(/^https?:\/\//, "")}</p>
    </>
  );
}
