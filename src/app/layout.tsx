import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { APP_NAME, APP_PITCH } from "@/lib/brand";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Display face for headings and big numbers; Geist stays for body text and labels.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_TITLE = `${APP_NAME} · live restaurant waitlist`;

// Pages set a short `title` ("Host stand"); the template adds the product name.
export const metadata: Metadata = {
  title: { default: SITE_TITLE, template: `%s · ${APP_NAME}` },
  description: APP_PITCH,
  applicationName: APP_NAME,
  openGraph: { title: SITE_TITLE, description: APP_PITCH, siteName: APP_NAME, type: "website" },
  twitter: { card: "summary", title: SITE_TITLE, description: APP_PITCH },
};

// Matches --navy in globals.css (browser UI can't read CSS variables).
export const viewport: Viewport = { themeColor: "#0f2a44" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
