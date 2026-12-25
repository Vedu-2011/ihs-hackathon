import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { StartWizard } from "@/components/start/start-wizard";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Open your line" };

export default function StartPage() {
  return (
    <>
      <main className="flex flex-1 flex-col bg-sand">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-8 px-4 pt-6 pb-12 sm:gap-12 sm:pt-10">
          <Link href="/" className="font-display text-xl font-extrabold tracking-tight text-navy">
            {APP_NAME}
          </Link>
          <div id="content" tabIndex={-1} className="outline-none">
            <StartWizard />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
