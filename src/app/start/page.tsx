import type { ResolvingMetadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { StartWizard } from "@/components/start/start-wizard";
import { APP_NAME } from "@/lib/brand";
import { publicPage } from "@/lib/site";

const PAGE = {
  path: "/start",
  title: "Open your line",
  description: "Open a line for your restaurant. Type its name, your tables and your menu, and get your PINs and a QR sign for the door.",
} as const;

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) => publicPage(PAGE, parent);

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
