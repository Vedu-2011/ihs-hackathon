import type { ResolvingMetadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ExtraSpots } from "@/components/tabletime/extra-spots";
import { HomePhone } from "@/components/tabletime/home-phone";
import { HomeRoom } from "@/components/tabletime/home-room";
import { JoinQrCode } from "@/components/tabletime/join-qr-code";
import { SampleLineButton } from "@/components/tabletime/sample-line-button";
import { PhonePicture, SignPicture, TablePicture } from "@/components/tabletime/step-pictures";
import { TapDemo } from "@/components/tabletime/tap-demo";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME, APP_PITCH } from "@/lib/brand";
import { requestOrigin } from "@/lib/request-origin";
import { DEMO_SLUG } from "@/lib/restaurants";
import { publicPage } from "@/lib/site";
import { cn } from "@/lib/utils";
import spanishNovember from "./then-and-now/pictures/spanish-november.webp";
import spanishNow from "./then-and-now/pictures/spanish-now.webp";

// One 1200 px column and one 12-column grid for every section. Words start on column 1 or column 8.
const wrap = "mx-auto w-full max-w-[77.5rem] px-5";
const grid = "grid gap-x-6 lg:grid-cols-12";
const band = "py-20 lg:py-32";
const h2 = "text-[8.1vw] leading-none font-extrabold tracking-[-0.04em] sm:text-[2.75rem] lg:text-[3.75rem]";
const h3 = "text-2xl leading-[1.1] font-extrabold lg:text-[1.75rem]";
const body = "text-lg leading-normal lg:text-xl lg:leading-normal";
const textLink = "font-semibold underline decoration-2 underline-offset-[5px] transition-colors hover:text-coral-deep active:opacity-70";

const STEPS = [
  { Picture: SignPicture, text: "Alex scans the code at the door and types a name." },
  { Picture: PhonePicture, text: "The phone shows the wait, and Alex keeps the page open." },
  { Picture: TablePicture, text: "A table is clean. LineLess tells the host who fits it." },
];

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) => publicPage({ path: "/", description: APP_PITCH }, parent);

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
          <h1 className="text-[12.2vw] leading-[0.95] font-extrabold tracking-[-0.045em] sm:text-[clamp(3.5rem,7.1vw,6.5rem)] lg:col-span-7">
            Know your wait. <span className="block text-coral-deep">Right on your phone.</span>
          </h1>
          <div className="mt-5 flex flex-col gap-5 lg:col-span-5 lg:col-start-8 lg:mt-0 lg:gap-6 lg:pb-2">
            <p>A waitlist for small restaurants. Keep the page open, and it tells you when your table is ready.</p>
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
          className="relative mt-3 max-lg:-mx-2 lg:mt-12"
        >
          <HomeRoom className="h-76 w-full rounded-3xl sm:h-[30rem] lg:h-[36rem] lg:rounded-[2.25rem]" />
          <HomePhone
            ready="play"
            className="mx-auto h-[20.5rem] w-60 sm:h-[23.5rem] max-sm:-mt-24 sm:absolute sm:right-6 sm:-bottom-8 lg:right-12 lg:-bottom-12 lg:h-[34rem] lg:w-[17.5rem]"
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
            <p className="text-balance lg:col-span-5 lg:col-start-8">You&apos;re the host now. Tap &ldquo;Notify Alex&rdquo; and watch the phone.</p>
          </div>
          <div className="mt-10 lg:mt-14">
            <TapDemo />
          </div>
          <ol className={cn(grid, "mt-12 gap-y-6 text-surface lg:mt-14")}>
            {STEPS.map(({ Picture, text }, i) => (
              <li key={text} className="flex items-center gap-5 lg:col-span-4">
                <Picture />
                <p>
                  <b className="font-display text-[#ff9a80]">{i + 1}.</b> {text}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. The number. */}
      <section className="bg-sand-deep">
        <div className={cn(wrap, band, grid, "items-center gap-y-10")}>
          <div className="flex flex-col gap-6 lg:col-span-6">
            <h2 className={h2}>
              The server crashes. <span className="block text-coral-deep">You keep your spot.</span>
            </h2>
            <p className="max-w-[31rem]">
              I crashed it 32 times over two pretend nights. Guests who tried again used to get a second spot in line. Now they keep the
              one they have.
            </p>
          </div>
          <ExtraSpots className="lg:col-span-6 lg:col-start-7" />
        </div>
      </section>

      {/* 4. New since November, old next to new. */}
      <section className={cn(wrap, band)}>
        <div className={cn(grid, "items-end gap-y-5")}>
          <h2 className={cn(h2, "lg:col-span-7")}>
            Phone in Spanish? <span className="block text-coral-deep">Now the line is too.</span>
          </h2>
          <p className="lg:col-span-5 lg:col-start-8">
            The page follows your phone.{" "}
            <Link href="/then-and-now" className={cn(textLink, "whitespace-nowrap text-navy")}>
              See every change since November
            </Link>
          </p>
        </div>
        <div className="relative mt-10 h-[42.5rem] overflow-hidden max-sm:-mx-2 rounded-3xl bg-[linear-gradient(200deg,#7fcabb,#cfeae3_75%)] text-navy sm:h-[40rem] lg:mt-14 lg:h-[36.5rem] lg:rounded-[2.25rem]">
          <div className="absolute inset-x-5 top-6 flex justify-between lg:inset-x-12 lg:top-1/2 lg:-translate-y-1/2">
            <p>
              <b className={cn(h3, "block font-display")}>November</b> English only
            </p>
            <p className="text-right">
              <b className={cn(h3, "block font-display")}>Now</b> Spanish too
            </p>
          </div>
          {/* On a phone only the top of the old page shows, above the new one. */}
          <div className="absolute inset-x-0 top-26 grid justify-center justify-items-center max-sm:*:[grid-area:1/1] sm:top-32 sm:flex lg:top-14">
            <Shot
              src={spanishNovember}
              alt="November: the join page in English, on a phone set to Spanish"
              className="w-[17.5rem] max-w-[calc(100vw-5.5rem)] shrink-0 sm:mt-12 sm:-mr-14 sm:w-72 lg:mt-24 lg:-mr-8 lg:w-80"
            />
            <Shot
              src={spanishNow}
              alt="Now: the same join page in Spanish"
              className="relative mt-[6.75rem] w-[20.5rem] max-w-[calc(100vw-2.75rem)] shrink-0 sm:mt-0 sm:w-88 sm:max-w-none lg:w-[25.5rem]"
            />
          </div>
        </div>
      </section>

      {/* 5. What it can't do yet: two order tickets still hanging on the kitchen rail. */}
      <section className="bg-sea-darker bg-[image:radial-gradient(60%_90%_at_95%_0%,#1f8a74,transparent)]">
        <div className={cn(wrap, band, grid, "items-center gap-y-14")}>
          <div className="text-sky lg:col-span-5">
            <h2 className={cn(h2, "text-surface")}>No real restaurant has used it yet.</h2>
            {/* Advice about the idea, quoted with permission. He hasn't tried the app, so the page says so. */}
            <figure className="mt-8 max-w-[31rem] lg:mt-10">
              <blockquote className="text-surface">
                &ldquo;I like your idea and wish you good luck with implementing it. Key to success is not making any mistakes in system
                operation.&rdquo;
              </blockquote>
              <figcaption className="mt-3">
                <b className="font-semibold text-surface">Dick Larson, MIT.</b> He studies waiting in line. He hasn&apos;t tested LineLess.
              </figcaption>
            </figure>
          </div>
          <div className="grid gap-x-6 gap-y-14 px-3 sm:grid-cols-2 lg:col-span-7 lg:col-start-6">
            <Ticket rail="sm:rounded-r-none">
              <p className="font-display text-[6.5rem] leading-[0.8] font-extrabold tracking-[-0.05em] text-sea-deep">9%</p>
              <div aria-hidden className="mt-7 grid grid-cols-8 gap-1.5">
                {Array.from({ length: 22 }, (_, i) => (
                  <Clock key={i} onTime={i < 2} />
                ))}
              </div>
              <p className="mt-6">
                <b className="font-semibold">Waits are often off.</b> On ten pretend nights, 9% of guests told a range, like 15 to 20
                minutes, were called inside it. Most were called sooner. If yours runs over, the page says so and you keep your spot.
              </p>
            </Ticket>
            <Ticket rail="sm:rounded-l-none">
              {/* The wavy line is what a spell checker draws under words nobody has checked. */}
              <p
                lang="es"
                className="font-display text-[3.1rem] leading-[1.2] font-extrabold tracking-[-0.045em] underline decoration-coral decoration-wavy decoration-2 underline-offset-[6px]"
              >
                <span className="block">¿Cuántas</span> <span className="block">personas</span> <span className="block">son?</span>
              </p>
              <p className="mt-6">
                That should ask how many people you are. <b className="font-semibold">No Spanish speaker has checked it yet.</b> A&nbsp;machine
                translated it.
              </p>
            </Ticket>
          </div>
        </div>
      </section>

      {/* 6. Open your line, or be a guest first. */}
      <section className="overflow-hidden bg-coral bg-[image:radial-gradient(60%_90%_at_95%_0%,#ff9a80,transparent)] text-navy">
        <div className={cn(wrap, grid, "items-center gap-y-14 pt-20 lg:pt-32")}>
          <div className="flex flex-col items-start gap-6 lg:col-span-7 lg:gap-8 lg:pb-32">
            <h2 className={h2}>
              Run a restaurant? <span className="block">Open your line tonight.</span>
            </h2>
            <p className="max-w-[34rem]">Type your tables and menu, print the sign, tape it to the door. It&apos;s free.</p>
            <Link href="/start" className={cn(buttonVariants({ variant: "navy" }), "h-15 rounded-xl px-7 text-lg max-sm:w-full lg:text-xl")}>
              Open your restaurant&apos;s line
            </Link>
          </div>
          {/* The sign, taped to a glass door. */}
          <div className="relative rounded-t-3xl bg-sea-darker p-4 pb-0 shadow-[0_0_70px_-10px_rgb(109_31_12/0.7)] lg:col-span-5 lg:col-start-8 lg:p-6 lg:pb-0">
            <div className="relative rounded-t-xl bg-[linear-gradient(115deg,#cfeae3_28%,#e9f7f3_28%_44%,#cfeae3_44%_52%,#e9f7f3_52%_58%,#bfe3da_58%)] pt-12 pr-4 pb-9 pl-8 lg:px-16 lg:pt-14 lg:pb-12">
              <span className="absolute top-1/2 left-3 h-32 w-3 -translate-y-1/2 rounded-md bg-navy shadow-[3px_5px_6px_rgb(10_30_51/0.3)] lg:left-5 lg:h-48 lg:w-4" />
              <div className="relative rounded-lg bg-surface p-3 pt-5 pb-4 text-center text-ink shadow-[0_18px_30px_-12px_rgb(10_30_51/0.5)] lg:p-7">
                <span className="absolute -top-3 left-1/2 h-7 w-20 -translate-x-1/2 -rotate-2 bg-coral" />
                <h2 className={cn(h3, "pt-2")}>Or be a guest first.</h2>
                <Suspense fallback={<div className="mx-auto mt-5 aspect-square w-full max-w-64 bg-foam max-md:hidden" />}>
                  <JoinQr />
                </Suspense>
                <p className="mt-4 max-md:hidden">Scan it with your phone, or</p>
                <p className="mt-2 md:hidden">Pick any name. White Crab is made up, so nobody is really hungry.</p>
                <Link href={`/r/${DEMO_SLUG}/join`} className={cn(textLink, "inline-block py-2 text-navy")}>
                  Join under your own name
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-navy text-sky">
        <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-8")}>
          <p>White Crab and its guests are made up.</p>
          <div className="flex flex-wrap gap-x-8">
            <Link href={`/host/${DEMO_SLUG}`} className="py-2 font-semibold text-surface underline-offset-4 hover:underline focus-visible:outline-surface">
              Demo host stand
            </Link>
            <Link href="/privacy" className="py-2 font-semibold text-surface underline-offset-4 hover:underline focus-visible:outline-surface">
              Privacy
            </Link>
            <a
              href="https://github.com/Vedu-2011/ihs-hackathon/blob/main/docs/PATCH-NOTES.md"
              className="py-2 font-semibold text-surface underline-offset-4 hover:underline focus-visible:outline-surface"
            >
              Patch notes
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}

// Paper with a torn edge, held by a steel rail. Side by side, the two rails meet.
function Ticket({ children, rail }: { children: React.ReactNode; rail: string }) {
  return (
    <div className="relative text-navy">
      <span className={cn("absolute -inset-x-3 -top-4 z-10 h-8 rounded-lg bg-[linear-gradient(#f4f7fa,#b9c8d6_45%,#8fa3b5)]", rail)} />
      <div className="h-full drop-shadow-[0_24px_24px_rgb(4_40_34/0.55)]">
        <div className="h-full bg-surface px-6 pt-12 pb-12 [clip-path:inset(0_0_1px)] [mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/18px_100%_repeat-x] lg:px-7">
          {children}
        </div>
      </div>
    </div>
  );
}

// One guest's wait. Green, 2 of 22 like the 9% = called inside the range we said. Coral = sooner or later than that.
function Clock({ onTime }: { onTime: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className="w-full">
      <circle cx={20} cy={20} r={19} className={onTime ? "fill-sea-deep" : "fill-coral"} />
      <path d="M20 9v11l7 5" fill="none" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" className={onTime ? "stroke-surface" : "stroke-navy"} />
    </svg>
  );
}

// A real screenshot in a phone that runs off the bottom of the panel.
function Shot({ src, alt, className }: { src: StaticImageData; alt: string; className?: string }) {
  return (
    <div className={cn("self-start rounded-[2.1rem] bg-navy-deep p-1.5 shadow-[0_30px_50px_-14px_rgb(10_60_52/0.8)] lg:rounded-[2.6rem] lg:p-2", className)}>
      <Image src={src} alt={alt} sizes="(min-width: 1024px) 408px, 352px" className="w-full rounded-[1.75rem] lg:rounded-[2.1rem]" />
    </div>
  );
}

// Absolute demo join URL from the request's own host. Request-time, so it sits inside Suspense.
async function JoinQr() {
  const url = `${await requestOrigin()}/r/${DEMO_SLUG}/join`;

  return (
    // Someone already on a phone can't scan it, so they get only the link.
    <div className="mx-auto mt-5 max-w-64 max-md:hidden">
      <JoinQrCode url={url} size={320} className="max-w-none" />
    </div>
  );
}
