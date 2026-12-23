// SERVER ONLY: the "table ready" alert that arrives with the page closed (Web Push).
// Off unless both VAPID keys are set; the app then works exactly as it did without alerts.

import { createECDH } from "node:crypto";
import { after } from "next/server";
import { sendNotification } from "web-push";
import { GUEST_TEXT } from "./i18n/guest-text";
import { statusUrl } from "./status-links";
import { takePushTarget, type PushTarget } from "./store";

const base64url = (text: string) => (/^[\w-]+$/.test(text) ? Buffer.from(text, "base64url") : null);

// The key pair, or null if it's missing or the two don't belong together.
function vapidKeys(): { publicKey: string; privateKey: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  if (!publicKey || !privateKey) return null;
  try {
    const curve = createECDH("prime256v1");
    curve.setPrivateKey(base64url(privateKey) ?? Buffer.alloc(0));
    if (curve.getPublicKey("base64url") === publicKey) return { publicKey, privateKey };
  } catch {
    // Not a private key at all: same as a pair that doesn't match.
  }
  console.error("[LineLess] VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY don't match, so alerts are off.");
  return null;
}

// What the browser needs to subscribe; null = alerts are off, so don't offer them.
export const pushPublicKey = () => vapidKeys()?.publicKey ?? null;

// Who the push services can reach about this app. Must be a public https or mailto address.
const contact = () => process.env.VAPID_SUBJECT?.trim() || "https://getlineless.vercel.app";

// The browser tells us where to send, so only the browsers' own push services are allowed.
// Otherwise anyone could make this server call any address they like.
const PUSH_HOSTS = [
  "fcm.googleapis.com", // Chrome, Edge on Android, Samsung Internet
  "jmt17.google.com", // Also Google's: Chrome has this address built in and gives it to some browsers
  ".push.services.mozilla.com", // Firefox
  ".push.apple.com", // Safari, iPhone and iPad
  ".notify.windows.com", // Edge on Windows
];
const MAX_ENDPOINT_LENGTH = 2048;

function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > MAX_ENDPOINT_LENGTH || !URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    PUSH_HOSTS.some((host) => (host.startsWith(".") ? url.hostname.endsWith(host) : url.hostname === host))
  );
}

// Only the fields we need, or null if this isn't a real browser subscription.
export function checkSubscription(input: unknown): Pick<PushTarget, "endpoint" | "keys"> | null {
  const { endpoint, keys } = (input ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } | null };
  if (!isPushEndpoint(endpoint)) return null;
  const { p256dh, auth } = keys ?? {};
  if (typeof p256dh !== "string" || typeof auth !== "string") return null;
  // An uncompressed P-256 point and a 16-byte secret (RFC 8291).
  if (base64url(p256dh)?.length !== 65 || base64url(auth)?.length !== 16) return null;
  return { endpoint, keys: { p256dh, auth } };
}

// Runs `task` once the response is on its way. Outside a request (unit tests) it just starts it.
export function afterResponse(task: () => Promise<unknown>): void {
  try {
    after(task);
  } catch {
    void task();
  }
}

// Past this, "your table is ready" is old news: the host may have given the table away.
const TTL_SECONDS = 10 * 60;
const SEND_TIMEOUT_MS = 5000;
const ATTEMPTS = 2;

type Ready = { slug: string; partyId: string; restaurantName: string; tableNumber: number | null };

// Never throws. "gone" = the guest's browser dropped the subscription.
export async function sendTableReady(ready: Ready): Promise<"sent" | "none" | "gone" | "failed"> {
  try {
    const keys = vapidKeys();
    const target = await takePushTarget(ready.partyId);
    if (!keys || !target) return "none";

    const t = GUEST_TEXT[target.language];
    const payload = JSON.stringify({
      title: t.ready.title,
      body: t.alert.push(ready.restaurantName, ready.tableNumber),
      lang: target.language,
      url: statusUrl(ready.slug, ready.partyId, target.language),
    });
    for (let attempt = 1; ; attempt++) {
      try {
        await sendNotification({ endpoint: target.endpoint, keys: target.keys }, payload, {
          vapidDetails: { subject: contact(), ...keys },
          TTL: TTL_SECONDS,
          urgency: "high",
          timeout: SEND_TIMEOUT_MS,
        });
        return "sent";
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return "gone";
        // Worth one more try only if the service was busy or unreachable.
        const temporary = status === undefined || status === 429 || status >= 500;
        if (!temporary || attempt === ATTEMPTS) {
          // Not the error itself: it carries the guest's push address.
          console.error(`[LineLess] Table-ready alert failed (${status ?? "no answer"}).`);
          return "failed";
        }
      }
    }
  } catch {
    console.error("[LineLess] Table-ready alert failed before sending.");
    return "failed";
  }
}
