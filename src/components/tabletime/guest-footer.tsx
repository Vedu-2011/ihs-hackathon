"use client";

import Link from "next/link";
import { useContext } from "react";
import { footerLink, SiteFooter } from "@/components/site-footer";
import { GUEST_TEXT } from "@/lib/i18n/guest-text";
import { GuestLanguageContext } from "./guest-language-context";

// The same footer in the guest's language, or in both while we don't know it.
export function GuestFooter() {
  const language = useContext(GuestLanguageContext);
  const { en, es } = GUEST_TEXT;
  return (
    <SiteFooter>
      <Link href={language ? `/privacy?lang=${language}` : "/privacy"} className={footerLink}>
        {language ? GUEST_TEXT[language].pageTitle.privacy : `${en.pageTitle.privacy} / ${es.pageTitle.privacy}`}
      </Link>
    </SiteFooter>
  );
}
