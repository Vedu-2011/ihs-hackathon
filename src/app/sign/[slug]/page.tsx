import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site-footer";
import { PrintButton } from "@/components/sign/print-button";
import { JoinQrCode } from "@/components/tabletime/join-qr-code";
import { LinkText } from "@/components/tabletime/link-text";
import { requestOrigin } from "@/lib/request-origin";
import { getRestaurant } from "@/lib/restaurant-store";
import { NOINDEX } from "@/lib/site";

export const metadata: Metadata = { title: "QR sign", robots: NOINDEX };

// A one-page sign for the front door: the restaurant's name and a big QR code to its line.
export default function SignPage({ params }: PageProps<"/sign/[slug]">) {
  return (
    <>
      <main id="content" tabIndex={-1} className="outline-none flex flex-1 flex-col items-center bg-sand px-4 py-6 print:bg-white print:p-0">
        <Suspense fallback={<div className="h-[80vh] w-full max-w-[8.5in] rounded-2xl bg-foam" />}>
          {params.then(({ slug }) => <SignContent slug={slug} />)}
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

async function SignContent({ slug }: { slug: string }) {
  const [restaurant, origin] = await Promise.all([getRestaurant(slug), requestOrigin()]);
  if (!restaurant) {
    return (
      <div className="mt-[12vh] flex w-full max-w-md flex-col items-start gap-4">
        <h1 className="text-5xl leading-none font-extrabold text-navy">Restaurant not found</h1>
        <p className="text-muted-foreground">We couldn&apos;t find a line at this link. Check the address and try again.</p>
        <Link href="/start" className="font-semibold text-coral-deep underline-offset-4 hover:underline">
          Open a new line
        </Link>
      </div>
    );
  }

  const url = `${origin}/r/${slug}/join`;
  return (
    <>
      <div className="mb-5 flex w-full max-w-[8.5in] flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-muted-foreground">Prints on one page. Tape it by the door or the host stand.</p>
        <PrintButton />
      </div>
      {/* Letter page, 0.5 in margins (see @page in globals.css). */}
      <article className="flex min-h-[calc(min(100vw,8.5in)*1.29)] w-full max-w-[8.5in] flex-col items-center justify-between gap-8 rounded-sm bg-white p-[7%] text-center shadow-lift print:h-[10in] print:min-h-0 print:max-w-none print:rounded-none print:shadow-none">
        <div className="flex flex-col items-center gap-3">
          <p className="text-[clamp(1rem,3vw,1.5rem)] font-semibold text-ink print:text-2xl">
            Skip the crowd at the door
          </p>
          <h1 className="text-[clamp(2.25rem,8vw,4.5rem)] leading-[1.02] font-extrabold break-words text-navy print:text-7xl">
            {restaurant.name}
          </h1>
        </div>
        <div className="flex w-full flex-col items-center gap-4">
          <div className="rounded-2xl bg-coral p-[4%] print:p-6">
            <div className="rounded-lg bg-white p-3">
              <JoinQrCode url={url} size={360} title={`QR code to join the line at ${restaurant.name}`} className="max-w-[min(60vw,360px)] print:max-w-[4.25in]" />
            </div>
          </div>
          <p className="font-display text-[clamp(1.5rem,5vw,2.75rem)] font-extrabold text-navy print:text-5xl">Scan to join the line</p>
          <p className="max-w-[28ch] text-[clamp(1rem,2.5vw,1.375rem)] text-ink print:text-2xl">
            Keep the page open. It tells you when your table is ready. No app needed.
          </p>
        </div>
        <p className="w-full text-sm text-ink print:text-base">
          <LinkText url={url.replace(/^https?:\/\//, "")} />
        </p>
      </article>
    </>
  );
}
