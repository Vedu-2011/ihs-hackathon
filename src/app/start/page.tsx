import type { Metadata } from "next";
import Link from "next/link";
import { StartWizard } from "@/components/start/start-wizard";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Open your line" };

export default function StartPage() {
  return (
    <main className="flex flex-1 flex-col bg-sand">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pt-6 pb-12 sm:pt-10">
        <Link href="/" className="font-display text-xl font-extrabold tracking-tight text-coral-deep">
          {APP_NAME}
        </Link>
        <div className="rounded-3xl bg-surface p-5 shadow-soft sm:p-8">
          <StartWizard />
        </div>
      </div>
    </main>
  );
}
