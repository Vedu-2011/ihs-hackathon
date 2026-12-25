import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import { APP_NAME, APP_PITCH, SITE_TITLE } from "@/lib/brand";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
});

// Display face for headings and big numbers; Hanken Grotesk is body text and labels.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

// Pages set a short `title` ("Host stand"); the template adds the product name.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${APP_NAME}` },
  description: APP_PITCH,
  applicationName: APP_NAME,
  openGraph: { title: SITE_TITLE, description: APP_PITCH, siteName: APP_NAME, type: "website" },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: APP_PITCH },
};

// Matches --navy in globals.css (browser UI can't read CSS variables).
export const viewport: Viewport = { themeColor: "#0f2a44" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${hanken.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Only shows for someone using the keyboard. Every page marks where its own part starts with id="content". */}
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-navy focus:px-4 focus:py-3 focus:font-semibold focus:text-surface focus:outline-3 focus:outline-offset-2 focus:outline-ring print:hidden"
        >
          Skip to the page
        </a>
        {children}
      </body>
    </html>
  );
}
