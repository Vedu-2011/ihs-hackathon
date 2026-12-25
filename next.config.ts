import type { NextConfig } from "next";

// Everything the pages load comes from the site itself. Next.js puts small scripts and styles of its own
// inside each page; the pages are built ahead of time, so those can't carry a one-time code and need
// 'unsafe-inline'. `next dev` also needs eval.
const CONTENT_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// The pages use none of these. Alerts aren't on this list: browsers ask the guest about those.
const TURNED_OFF = ["accelerometer", "camera", "display-capture", "geolocation", "gyroscope", "magnetometer", "microphone", "midi", "payment", "usb"];

const PAGE_HEADERS = [
  { key: "Content-Security-Policy", value: CONTENT_POLICY },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Links out don't carry a guest's own link.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: TURNED_OFF.map((feature) => `${feature}=()`).join(", ") },
];

const nextConfig: NextConfig = {
  headers: async () => [{ source: "/(.*)", headers: PAGE_HEADERS }],
  // Don't tell visitors what the server runs on.
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
