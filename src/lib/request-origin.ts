import { headers } from "next/headers";

// "https://getlineless.vercel.app" (or http://localhost:3000) from the request's own host, so
// QR codes work on localhost, previews and production alike. Request-time only (inside Suspense).
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  // Only the host the browser really asked for. x-forwarded-host is something any visitor can write.
  const host = h.get("host") ?? "localhost:3000";
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = h.get("x-forwarded-proto") === "http" || isLocal ? "http" : "https";
  return `${proto}://${host}`;
}
