import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ExtraSpots } from "@/components/tabletime/extra-spots";
import { HomePhone } from "@/components/tabletime/home-phone";
import { HomeRoom } from "@/components/tabletime/home-room";
import { JoinQrCode } from "@/components/tabletime/join-qr-code";
import { SampleLineButton } from "@/components/tabletime/sample-line-button";
import { SignPicture, TablePicture, WalkPicture } from "@/components/tabletime/step-pictures";
import { TapDemo } from "@/components/tabletime/tap-demo";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { requestOrigin } from "@/lib/request-origin";
import { DEMO_SLUG } from "@/lib/restaurants";
import { cn } from "@/lib/utils";
import spanishNovember from "./then-and-now/pictures/spanish-november.webp";
import spanishNow from "./then-and-now/pictures/spanish-now.webp";

// One 1200 px column and one 12-column grid for every section. Words start on column 1 or column 8.
const wrap = "mx-auto w-full max-w-[77.5rem] px-5";
const grid = "grid gap-x-6 lg:grid-cols-12";
const band = "py-20 lg:py-32";
const h2 = "text-[2.375rem] leading-none font-extrabold tracking-[-0.04em] text-balance lg:text-[3.75rem]";
const h3 = "text-2xl leading-[1.1] font-extrabold lg:text-[1.75rem]";
const body = "text-lg leading-normal lg:text-xl lg:leading-normal";
const textLink = "font-semibold underline decoration-2 underline-offset-[5px] transition-colors hover:text-coral-deep active:opacity-70";

const STEPS = [
  { Picture: SignPicture, text: "Alex scans the code at the door and types a name." },
  { Picture: WalkPicture, text: "The phone shows a number and a wait, so Alex goes for a walk." },
  { Picture: TablePicture, text: "A table is clean. LineLess tells the host who fits it." },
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

      {/* 3. Old next to new. */}
      <section className={cn(wrap, band)}>
        <div className={cn(grid, "items-end gap-y-5")}>
          <h2 className={cn(h2, "lg:col-span-7")}>
            In November, English only. <span className="block text-coral-deep">Now, Spanish too.</span>
          </h2>
          <p className="lg:col-span-5 lg:col-start-8">
            The page follows the phone. Also new: the room map, and a line for any restaurant.{" "}
            <Link href="/then-and-now" className={cn(textLink, "whitespace-nowrap text-navy")}>
              See every change
            </Link>
          </p>
        </div>
        <div className="mt-10 grid h-[25rem] grid-cols-2 gap-4 overflow-hidden rounded-3xl bg-[linear-gradient(200deg,#7fcabb,#cfeae3_75%)] px-4 sm:h-[36rem] lg:mt-14 lg:h-[42rem] lg:grid-cols-12 lg:gap-6 lg:rounded-[2.25rem] lg:px-12">
          <OldNew
            label="November"
            src={spanishNovember}
            alt="November 4: the join page in English, on a phone set to Spanish"
            className="pt-16 lg:col-span-4 lg:col-start-2 lg:pt-28"
          />
          <OldNew
            label="Now"
            src={spanishNow}
            alt="Now: the same join page in Spanish"
            className="pt-6 lg:col-span-5 lg:col-start-7 lg:pt-12"
          />
        </div>
      </section>

      {/* 4. The number, then what it can't do. */}
      <section className="bg-sand-deep">
        <div className={cn(wrap, band)}>
          <div className={cn(grid, "items-end gap-y-10")}>
            <div className="flex flex-col gap-6 lg:col-span-6">
              <h2 className={h2}>
                The server crashes. <span className="block text-coral-deep">You keep your spot.</span>
              </h2>
              <p className="max-w-[31rem]">
                I crashed it 32 times over two pretend nights. Guests who tried again used to get a second spot in line. Now they keep
                the one they have.
              </p>
            </div>
            <ExtraSpots className="lg:col-span-6 lg:col-start-7" />
          </div>
          <div className={cn(grid, "mt-20 items-start gap-y-6 lg:mt-32")}>
            <h2 className={cn(h2, "lg:col-span-7")}>
              No real restaurant <span className="block">has used it yet.</span>
            </h2>
            <div className="flex flex-col gap-5 lg:col-span-5 lg:col-start-8 lg:pt-1">
              <p>
                <b className="font-semibold text-navy">Long waits are often off.</b> On two pretend nights, only 24% were right to within
                5 minutes.
              </p>
              <p>
                <b className="font-semibold text-navy">The Spanish is unchecked.</b> A machine translated it, and no Spanish speaker has
                read it yet.
              </p>
            </div>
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
            <p className="mt-2 md:hidden">Pick any name. White Crab is made up, so nobody is really hungry.</p>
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

// A real screenshot in a phone that runs off the bottom of the panel.
function OldNew({ label, src, alt, className }: { label: string; src: StaticImageData; alt: string; className?: string }) {
  return (
    <figure className={className}>
      <figcaption className={cn(h3, "mb-4 text-center font-display text-navy")}>{label}</figcaption>
      <div className="mx-auto max-w-[23rem] rounded-[1.4rem] bg-navy-deep p-1 shadow-[0_30px_50px_-18px_rgb(14_92_79/0.8)] sm:rounded-[2.6rem] sm:p-2">
        <Image src={src} alt={alt} sizes="(min-width: 640px) 352px, 44vw" className="w-full rounded-[1.15rem] sm:rounded-[2.1rem]" />
      </div>
    </figure>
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
