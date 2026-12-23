import { headers } from "next/headers";

// "https://getlineless.vercel.app" (or http://localhost:3000) from the request's own host, so
// QR codes work on localhost, previews and production alike. Request-time only (inside Suspense).
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = h.get("x-forwarded-proto") ?? (isLocal ? "http" : "https");
  return `${proto}://${host}`;
}
