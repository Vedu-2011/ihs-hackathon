import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <main id="content" tabIndex={-1} className="mx-auto flex w-full max-w-[90rem] flex-1 flex-col items-start px-5 pt-4 pb-16 outline-none sm:px-10 lg:pt-6">
        <p className="rounded-lg bg-navy px-4 py-2 font-display text-lg font-extrabold tracking-tight text-surface">{APP_NAME}</p>
        <h1 className="mt-16 text-[11.6vw] leading-[0.95] font-extrabold tracking-[-0.045em] sm:text-8xl">Nobody is in line here.</h1>
        <p className="mt-6 max-w-md text-lg leading-snug lg:text-xl">This page doesn&apos;t exist. Check the link, or scan the code at the door again.</p>
        <Link href="/" className={cn(buttonVariants(), "mt-7 h-14 px-7 text-lg")}>
          Go to the home page
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
