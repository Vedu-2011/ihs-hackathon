import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { HomePhone } from "@/components/tabletime/home-phone";
import { HomeRoom } from "@/components/tabletime/home-room";
import { JoinQrCode } from "@/components/tabletime/join-qr-code";
import { SampleLineButton } from "@/components/tabletime/sample-line-button";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { requestOrigin } from "@/lib/request-origin";
import { DEMO_SLUG } from "@/lib/restaurants";
import { cn } from "@/lib/utils";
import guestScreen from "./home/guest-status.webp";
import hostScreen from "./home/host-map.webp";

const textLink = "font-semibold underline underline-offset-4";

export default function Home() {
  return (
    <main id="content" tabIndex={-1} className="flex flex-1 flex-col overflow-x-clip outline-none">
      {/* First screen: the name, one line, one thing to do, and the room. Everything else is below. */}
      <section className="h-svh min-h-[40rem] overflow-hidden">
        <div className="mx-auto flex w-full max-w-[90rem] flex-col px-5 pt-4 sm:px-10 lg:pt-6">
        <div className="flex items-center justify-between gap-4">
          <p className="w-fit rounded-lg bg-navy px-4 py-2 font-display text-lg font-extrabold tracking-tight text-surface">
            {APP_NAME}
          </p>
          <Link href="/then-and-now" className={cn(textLink, "py-2.5 text-navy")}>
            New since November
          </Link>
        </div>
        <h1 className="mt-8 text-[11.6vw] sm:text-[clamp(3.35rem,8.7vw,9.5rem)] leading-[0.95] font-extrabold tracking-[-0.045em] lg:mt-10">
          Know your wait. <span className="block text-balance">Then go for a walk.</span>
        </h1>
        <p className="relative z-10 mt-5 max-w-md text-lg leading-snug text-navy lg:mt-7 lg:text-xl">
          A waitlist for small restaurants: guests see their wait on their own phone, and the host calls them when a table is free.
        </p>
        <div className="relative z-10 mt-6 flex flex-col gap-3 lg:mt-7 lg:max-w-xs">
          <SampleLineButton />
          <p className="text-muted-foreground">
            Sample restaurant. No sign-up.
            {/* Its own line, so it never runs under the room map on a laptop. */}
            <Link href="/start" className={cn(textLink, "block w-fit py-1 text-navy")}>
              Or open a line for your own restaurant
            </Link>
          </p>
        </div>
        <div className="relative mx-auto mt-8 w-[112%] max-w-[72rem] self-center sm:w-full lg:-mt-44 lg:mr-0 lg:ml-auto lg:w-[72%] lg:self-end">
          <HomeRoom className="max-sm:-translate-x-[21%]" />
          <HomePhone className="absolute top-0 right-[13%] w-[8.25rem] sm:right-0 sm:w-56 lg:-top-56 lg:w-[17.5rem]" />
        </div>
        </div>
      </section>

      <section className="bg-navy text-sky">
        <div className="mx-auto grid w-full max-w-[90rem] items-end gap-10 px-5 pt-16 sm:px-10 md:grid-cols-[1.2fr_1fr] lg:gap-24 lg:pt-28">
          <div className="flex max-w-xl flex-col gap-5 self-center md:pb-24">
            <h2 className="text-4xl leading-[1.02] font-extrabold text-balance text-surface lg:text-6xl">Your place in line, on your own phone.</h2>
            <p className="text-lg leading-relaxed">
              Scan the code at the door and type a name. The page shows your number and your wait, worked out from
              the free tables and how fast guests are being seated tonight. Order a drink while you wait, in English or Spanish.
            </p>
            <p className="text-lg leading-relaxed">Turn on the alert and it can reach you with the page closed. No app to download.</p>
          </div>
          <Image
            src={guestScreen}
            alt="A guest's phone showing their number in line, the wait and the menu"
            sizes="(min-width: 768px) 360px, 80vw"
            className="mx-auto w-4/5 max-w-[22.5rem] rounded-t-3xl"
          />
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-[90rem] flex-col gap-10 px-5 py-16 sm:px-10 lg:gap-14 lg:py-28">
        <div className="flex max-w-3xl flex-col gap-5">
          <h2 className="text-4xl leading-[1.02] font-extrabold text-balance lg:text-6xl">The host runs the night from one map.</h2>
          <p className="text-lg leading-relaxed">
            Every table stands where it does in the room. When one is clean, LineLess says which party fits it, and one tap tells
            them. Guests who give up get counted, so the owner sees what the waits cost.
          </p>
          <Link href={`/host/${DEMO_SLUG}`} className={cn(textLink, "w-fit py-2 text-lg text-coral-deep")}>
            Open the demo host stand
          </Link>
        </div>
        {/* On a phone the whole screen is too small to read, so it shows only the room. */}
        <div className="overflow-hidden rounded-2xl max-md:aspect-[2.03]">
          <Image
            src={hostScreen}
            alt="The host stand: a map of the room with seated, free and held tables, and the line below"
            sizes="(min-width: 1440px) 1360px, (min-width: 768px) 100vw, 142vw"
            className="w-full max-md:w-[142%] max-md:max-w-none max-md:-translate-x-[25.6%] max-md:-translate-y-[36%]"
          />
        </div>
      </section>

      <section className="bg-sand-deep">
        <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-10 px-5 py-16 sm:px-10 md:flex-row md:items-center lg:gap-20 lg:py-24">
          <Suspense fallback={<div className="size-[236px] shrink-0 animate-pulse max-md:hidden rounded-2xl bg-foam motion-reduce:animate-none" />}>
            <JoinQr />
          </Suspense>
          <div className="flex max-w-xl flex-col items-start gap-4">
            <h2 className="text-4xl leading-[1.02] font-extrabold text-balance lg:text-5xl">Try it the way a guest does.</h2>
            <p className="text-lg leading-relaxed">
              <span className="max-md:hidden">Point your phone at the code and join under any name. </span>
              <span className="md:hidden">Join under any name. </span>
              The restaurant is made up, so nobody is really hungry.
            </p>
            <Link href={`/r/${DEMO_SLUG}/join`} className={cn(textLink, "py-2 text-lg")}>
              Try the demo
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-[90rem] flex-col items-start gap-6 px-5 py-20 sm:px-10 lg:py-32">
        <h2 className="max-w-4xl text-5xl leading-[0.98] font-extrabold tracking-[-0.035em] lg:text-8xl">Run a restaurant? Open your line tonight.</h2>
        <p className="max-w-xl text-lg leading-relaxed">
          Type your tables and menu, print the sign, tape it to the door. It&apos;s free and takes a few minutes.
        </p>
        <Link href="/start" className={cn(buttonVariants({ variant: "navy" }), "h-14 px-7 text-lg")}>
          Open your restaurant&apos;s line
        </Link>
      </section>
    </main>
  );
}

// Absolute demo join URL from the request's own host. Request-time, so it sits inside Suspense.
async function JoinQr() {
  const url = `${await requestOrigin()}/r/${DEMO_SLUG}/join`;

  return (
    // Someone already on a phone can't scan it, so they get only the link.
    <div className="w-fit shrink-0 rounded-2xl bg-surface p-4 max-md:hidden">
      <JoinQrCode url={url} size={204} />
    </div>
  );
}
