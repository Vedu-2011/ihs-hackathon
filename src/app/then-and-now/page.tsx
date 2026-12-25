import type { ResolvingMetadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SampleLineButton } from "@/components/tabletime/sample-line-button";
import { APP_NAME } from "@/lib/brand";
import { publicPage } from "@/lib/site";
import { cn } from "@/lib/utils";
import hostNovember from "./pictures/host-november.webp";
import hostNow from "./pictures/host-now.webp";
import linkNovember from "./pictures/link-november.webp";
import linkNow from "./pictures/link-now.webp";
import spanishNovember from "./pictures/spanish-november.webp";
import spanishNow from "./pictures/spanish-now.webp";

const PAGE = {
  path: "/then-and-now",
  title: "November and now",
  description: "The same three screens of LineLess, on November 4 and today.",
} as const;

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) => publicPage(PAGE, parent);

const REPO = "https://github.com/Vedu-2011/ihs-hackathon";
// Words on the left, the two phones on the right; one above the other on a phone.
const row = "mx-auto grid w-full max-w-[90rem] items-center gap-8 px-5 sm:px-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16";
const textLink = "font-semibold underline underline-offset-4";

export default function ThenAndNow() {
  return (
    <>
      <main id="content" tabIndex={-1} className="flex flex-1 flex-col overflow-x-clip outline-none">
        <div className="mx-auto w-full max-w-[90rem] px-5 pt-4 sm:px-10 lg:pt-6">
          <Link href="/" className="block w-fit rounded-lg bg-navy px-4 py-2 font-display text-lg font-extrabold tracking-tight text-surface">
            {APP_NAME}
          </Link>
        </div>

        <section className={cn(row, "pt-8 pb-14 lg:pt-6 lg:pb-24")}>
          <div className="flex flex-col items-start gap-5">
            <h1 className="text-[12.5vw] leading-[0.95] font-extrabold tracking-[-0.045em] sm:text-[clamp(3.5rem,6.4vw,6.5rem)]">
              <span className="block">In November,</span>
              <span className="block">one restaurant.</span>
              <span className="block text-coral-deep">Now, any.</span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed">
              This is the same link, twice. In November only my made-up restaurant had a line. Now an owner types a name and their
              tables, and the link works.
            </p>
            <Link href="/start" className={cn(textLink, "py-2 text-lg text-navy")}>
              Open a line and see
            </Link>
          </div>
          <Pair
            kind="phone"
            before={{ src: linkNovember, alt: "November 4: Sunny Corner Cafe's link says Restaurant not found" }}
            after={{ src: linkNow, alt: "Now: Sunny Corner Cafe's link opens its own Join the line page" }}
          />
        </section>

        <Change
          title="A strip of tables, now the whole room"
          body="The same four guests are waiting in both. In November the host read down a list. Now the host drags a party onto a free table."
          link={{ href: "/host/demo", label: "Open the demo host stand" }}
          wide
        >
          <Pair
            kind="laptop"
            before={{ src: hostNovember, alt: "November 4: the host stand, with tables in a strip and guests in a list" }}
            after={{ src: hostNow, alt: "Now: the host stand, with a map of the room and guests to drag onto it" }}
          />
        </Change>

        <Change
          title="The same phone, set to Spanish"
          body="In November it got English. Now the page follows the phone. The Spanish is machine-translated, and no Spanish speaker has checked it yet."
          link={{ href: "/r/demo/join", label: "Join and tap Español" }}
        >
          <Pair
            kind="phone"
            before={{ src: spanishNovember, alt: "November 4: the join page in English on a phone set to Spanish" }}
            after={{ src: spanishNow, alt: "Now: the same join page in Spanish" }}
          />
        </Change>

        <section className="bg-navy text-sky">
          <div className="mx-auto flex w-full max-w-[90rem] flex-col items-start gap-6 px-5 py-16 sm:px-10 lg:py-28">
            <h2 className="text-4xl leading-[1.02] font-extrabold text-surface lg:text-6xl">Now try it yourself.</h2>
            <SampleLineButton />
            <p className="max-w-2xl text-lg leading-relaxed">
              Every change, with its commit, is in the{" "}
              <a href={`${REPO}/blob/main/docs/PATCH-NOTES.md`} className={cn(textLink, "text-surface")}>
                patch notes
              </a>
              . November is{" "}
              <a href={`${REPO}/commit/6d1dd4b`} className={cn(textLink, "text-surface")}>
                this commit
              </a>
              . Its phone pictures are from the live site. Its host stand, and everything under Now, ran on my own computer.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function Change({
  title,
  body,
  link,
  wide,
  children,
}: {
  title: string;
  body: string;
  link: { href: string; label: string };
  // Laptop screens need the full width, so they go under the words.
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(wide && "bg-sand-deep")}>
      <div className={cn(row, "py-14 lg:py-24", wide && "lg:grid-cols-1 lg:gap-12")}>
        <div className="flex max-w-2xl flex-col items-start gap-3">
          <h2 className="text-4xl leading-[1.02] font-extrabold text-balance lg:text-6xl">{title}</h2>
          <p className="text-lg leading-relaxed">{body}</p>
          <Link href={link.href} className={cn(textLink, "py-2 text-lg text-navy")}>
            {link.label}
          </Link>
        </div>
        {children}
      </div>
    </section>
  );
}

type Picture = { src: StaticImageData; alt: string };

// Old on the left, new on the right. Laptop screens stack on a phone, so they stay big enough to read.
function Pair({ kind, before, after }: { kind: "phone" | "laptop"; before: Picture; after: Picture }) {
  const phone = kind === "phone";
  return (
    <div className={cn("grid gap-x-3 gap-y-8 sm:gap-x-8", phone ? "max-w-2xl grid-cols-2" : "lg:grid-cols-2")}>
      {[
        { label: "November 4", ...before },
        { label: "Now", ...after },
      ].map(({ label, src, alt }, i) => (
        <figure key={label} className="flex flex-col gap-3">
          <figcaption className={cn("font-display text-2xl font-extrabold", i === 0 ? "text-muted-foreground" : "text-coral-deep")}>
            {label}
          </figcaption>
          <Image
            src={src}
            alt={alt}
            sizes={phone ? "(min-width: 1024px) 300px, 46vw" : "(min-width: 1024px) 50vw, (min-width: 640px) 100vw, 160vw"}
            className={cn("w-full bg-surface shadow-soft", phone ? "rounded-2xl sm:rounded-3xl" : "rounded-xl max-sm:aspect-[4/3] max-sm:object-cover max-sm:object-left")}
          />
        </figure>
      ))}
    </div>
  );
}
