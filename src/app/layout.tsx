import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { APP_NAME, APP_PITCH } from "@/lib/brand";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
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

export const viewport: Viewport = { themeColor: "#047857" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
