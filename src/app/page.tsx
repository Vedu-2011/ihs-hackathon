import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ExtraSpots } from "@/components/tabletime/extra-spots";
import { HomePhone } from "@/components/tabletime/home-phone";
import { HomeRoom } from "@/components/tabletime/home-room";
import { JoinQrCode } from "@/components/tabletime/join-qr-code";
import { SampleLineButton } from "@/components/tabletime/sample-line-button";
import { TapDemo } from "@/components/tabletime/tap-demo";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { requestOrigin } from "@/lib/request-origin";
import { DEMO_SLUG } from "@/lib/restaurants";
import { cn } from "@/lib/utils";
import novemberList from "./home/november-list.webp";
import nowRoom from "./home/now-room.webp";

// One 1200 px column and one 12-column grid for every section. Words start on column 1 or column 8.
const wrap = "mx-auto w-full max-w-[77.5rem] px-5";
const grid = "grid gap-x-6 lg:grid-cols-12";
const band = "py-20 lg:py-32";
const h2 = "text-[2.375rem] leading-none font-extrabold tracking-[-0.04em] text-balance lg:text-[3.75rem]";
const h3 = "text-2xl leading-[1.1] font-extrabold lg:text-[1.75rem]";
const body = "text-lg leading-normal lg:text-xl lg:leading-normal";
const textLink = "font-semibold underline decoration-2 underline-offset-[5px] transition-colors hover:text-coral-deep active:opacity-70";

const STEPS = [
  "Alex scans the code at the door and types a name.",
  "A table is clean. LineLess says who fits it.",
  "The host taps once, and Alex's phone turns green.",
];

const LIMITS = [
  { title: "No real night yet.", text: "No restaurant has used it with real guests." },
  { title: "Long waits are often off.", text: "On two pretend nights, 24% of guests told a wait were called within 5 minutes of it." },
  { title: "The Spanish is unchecked.", text: "A machine translated it. No Spanish speaker has read it yet." },
];

export default function Home() {
  return (
    <main id="content" tabIndex={-1} className={cn("flex flex-1 flex-col overflow-x-clip outline-none", body)}>
      {/* 1. A table turns free and the phone says so. */}
      <section className={wrap}>
        <nav className="flex h-18 items-center justify-between lg:h-22">
          <p className="rounded-lg bg-navy px-4 py-2 font-display text-xl leading-tight font-extrabold tracking-tight text-surface">{APP_NAME}</p>
          <div className="flex gap-8 text-navy">
            <Link href={`/host/${DEMO_SLUG}`} className="py-2.5 font-semibold transition-colors hover:text-coral-deep max-sm:hidden">
              Host stand
            </Link>
            <Link href="/then-and-now" className="py-2.5 font-semibold transition-colors hover:text-coral-deep">
              New since November
            </Link>
          </div>
        </nav>
        <div className={cn(grid, "items-end pt-2 lg:pt-4")}>
          <h1 className="text-[12.2vw] leading-[0.95] font-extrabold tracking-[-0.05em] sm:text-[clamp(3.5rem,7.1vw,6.5rem)] lg:col-span-7">
            Know your wait. <span className="block text-coral-deep">Go for a walk.</span>
          </h1>
          <div className="mt-5 flex flex-col gap-5 lg:col-span-5 lg:col-start-8 lg:mt-0 lg:gap-6 lg:pb-2">
            <p>A waitlist for small restaurants. Your phone tells you when your table is ready.</p>
            <div className="flex flex-col gap-x-7 gap-y-2 sm:flex-row sm:items-start">
              <SampleLineButton />
              <Link href="/start" className={cn(textLink, "w-fit py-2.5 text-navy sm:py-3.5")}>
                Open your own
              </Link>
            </div>
          </div>
        </div>
        <div
          role="img"
          aria-label="A dining room from above. Table 6 just came free, and the guest's phone says: Your table is ready, Table 6."
          className="relative mt-6 max-lg:-mx-2 lg:mt-12"
        >
          <HomeRoom className="h-88 w-full rounded-3xl max-lg:rounded-b-3xl sm:h-[30rem] lg:h-[36rem] lg:rounded-[2.25rem]" />
          <HomePhone
            ready="play"
            className="mx-auto h-[27rem] w-60 max-sm:-mt-22 sm:absolute sm:right-6 sm:-bottom-8 lg:right-12 lg:-bottom-12 lg:h-[34rem] lg:w-[17.5rem]"
          />
        </div>
      </section>

      {/* 2. The same moment on both screens, and the visitor is the host. */}
      <section className="mt-16 bg-navy bg-[image:radial-gradient(60%_80%_at_90%_0%,#25527d,transparent)] text-sky sm:mt-28 lg:mt-36">
        <div className={cn(wrap, band)}>
          <div className={cn(grid, "items-end gap-y-5")}>
            <h2 className={cn(h2, "text-surface lg:col-span-7")}>
              The host taps once. <span className="block text-[#ff9a80]">Your phone turns green.</span>
            </h2>
            <p className="lg:col-span-5 lg:col-start-8">You&apos;re the host now. Tap &ldquo;Notify Alex&rdquo; and watch the phone.</p>
          </div>
          <div className="mt-10 lg:mt-14">
            <TapDemo />
          </div>
          <ol className={cn(grid, "mt-12 gap-y-6 text-surface lg:mt-14")}>
            {STEPS.map((step, i) => (
              <li key={step} className="flex gap-4 lg:col-span-4">
                <span aria-hidden className={cn(h2, "w-8 shrink-0 text-[#ff9a80] lg:w-9")}>
                  {i + 1}
                </span>
                <p className="text-pretty">{step}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. Old next to new. */}
      <section className={cn(wrap, band)}>
        <div className={cn(grid, "items-end gap-y-5")}>
          <h2 className={cn(h2, "lg:col-span-7")}>
            In November, a list. <span className="block text-coral-deep">Now, the whole room.</span>
          </h2>
          <p className="lg:col-span-5 lg:col-start-8">
            The same four guests are waiting in both.{" "}
            <Link href="/then-and-now" className={cn(textLink, "text-navy")}>
              See all three changes
            </Link>
          </p>
        </div>
        <div className="mt-10 rounded-3xl bg-[linear-gradient(200deg,#8fd3c5,#cfeae3_70%)] p-4 pb-8 lg:mt-14 lg:rounded-[2.25rem] lg:p-12">
          <div className={cn(grid, "items-start gap-y-8")}>
            <figure className="lg:col-span-5 lg:row-start-1">
              <figcaption className={cn(h3, "mb-4 font-display text-navy")}>November 4</figcaption>
              <Image
                src={novemberList}
                alt="The old host stand: tables in a strip, guests in a list"
                sizes="(min-width: 1024px) 460px, 92vw"
                className="w-full rounded-2xl shadow-[0_20px_36px_-20px_rgb(14_92_79/0.6)]"
              />
            </figure>
            <figure className="lg:col-span-7 lg:row-start-1 lg:mt-20">
              <figcaption className={cn(h3, "mb-4 font-display text-navy")}>Now</figcaption>
              <Image
                src={nowRoom}
                alt="The host stand now: a map of the room, with table 6 free and table 10 being cleaned"
                sizes="(min-width: 1024px) 700px, 130vw"
                className="w-full rounded-2xl shadow-[0_36px_56px_-22px_rgb(14_92_79/0.75)] max-sm:aspect-[4/3] max-sm:object-cover"
              />
            </figure>
          </div>
        </div>
      </section>

      {/* 4. The number, then what it can't do. */}
      <section className="bg-sand-deep">
        <div className={cn(wrap, band)}>
          <div className={cn(grid, "items-end gap-y-10")}>
            <div className="flex flex-col gap-6 lg:col-span-6">
              <h2 className={h2}>
                I crashed it 32 times. <span className="block text-coral-deep">Nobody got two spots.</span>
              </h2>
              <p className="max-w-[32rem]">
                Two pretend nights, 16 server crashes each. Guests who tried again used to get a second spot in line. Now they keep the
                one they have.
              </p>
            </div>
            <ExtraSpots className="lg:col-span-6 lg:col-start-7" />
          </div>
          <div className="mt-16 rounded-3xl bg-sand p-6 lg:mt-24 lg:p-12">
            <h2 className={cn(h3, "text-coral-deep")}>What it can&apos;t do yet</h2>
            <ul className="mt-6 grid gap-x-10 gap-y-6 lg:mt-8 lg:grid-cols-3">
              {LIMITS.map(({ title, text }) => (
                <li key={title}>
                  <p className="font-semibold text-navy">{title}</p>
                  <p className="mt-1">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 5. Open your line, or be a guest first. */}
      <section className="bg-coral bg-[image:radial-gradient(60%_90%_at_95%_0%,#ff9a80,transparent)] text-navy">
        <div className={cn(wrap, band, grid, "items-center gap-y-12")}>
          <div className="flex flex-col items-start gap-6 lg:col-span-7 lg:gap-8">
            <h2 className={h2}>Run a restaurant? Open your line tonight.</h2>
            <p className="max-w-[34rem]">Type your tables and menu, print the sign, tape it to the door. It&apos;s free.</p>
            <Link href="/start" className={cn(buttonVariants({ variant: "navy" }), "h-15 rounded-xl px-7 text-lg max-sm:w-full lg:text-xl")}>
              Open your restaurant&apos;s line
            </Link>
          </div>
          <div className="rounded-3xl bg-surface p-6 text-ink shadow-[0_36px_56px_-24px_rgb(109_31_12/0.6)] lg:col-span-4 lg:col-start-9 lg:p-8">
            <h2 className={h3}>Or be a guest first.</h2>
            <Suspense fallback={<div className="mt-5 aspect-square w-full rounded-xl bg-foam max-md:hidden" />}>
              <JoinQr />
            </Suspense>
            <p className="mt-4 max-md:hidden">Scan it with your phone, or</p>
            <Link href={`/r/${DEMO_SLUG}/join`} className={cn(textLink, "inline-block py-2 text-navy")}>
              Join under your own name
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-navy text-sky">
        <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-8")}>
          <p>White Crab and its guests are made up.</p>
          <div className="flex flex-wrap gap-x-8">
            <Link href={`/host/${DEMO_SLUG}`} className="py-2 font-semibold text-surface underline-offset-4 hover:underline">
              Demo host stand
            </Link>
            <a
              href="https://github.com/Vedu-2011/ihs-hackathon/blob/main/docs/PATCH-NOTES.md"
              className="py-2 font-semibold text-surface underline-offset-4 hover:underline"
            >
              Patch notes
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}

// Absolute demo join URL from the request's own host. Request-time, so it sits inside Suspense.
async function JoinQr() {
  const url = `${await requestOrigin()}/r/${DEMO_SLUG}/join`;

  return (
    // Someone already on a phone can't scan it, so they get only the link.
    <div className="mt-5 max-md:hidden">
      <JoinQrCode url={url} size={320} className="max-w-none" />
    </div>
  );
}
