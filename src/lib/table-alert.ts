"use client";

// Browser side of the "table ready" alert: what this phone can do, and turning it on.

import { postJson } from "./client-api";
import type { Language } from "./i18n/language";

// "add-to-home" = iPhone or iPad in a normal tab, where Apple doesn't allow alerts yet.
export type AlertSupport = "offer" | "add-to-home" | "denied" | "unsupported";

export function alertSupport(): AlertSupport {
  // iPads say they're Macs, but no Mac has a touch screen.
  const isApplePhone =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isApplePhone && !window.matchMedia("(display-mode: standalone)").matches) return "add-to-home";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return Notification.permission === "denied" ? "denied" : "offer";
}

const flagKey = (partyId: string) => `lineless:alert:${partyId}`;

// Did this phone turn the alert on for this party? (Storage can be blocked: then the page asks again.)
export function alertWasOn(partyId: string): boolean {
  try {
    return window.localStorage.getItem(flagKey(partyId)) === "1" && Notification.permission === "granted";
  } catch {
    return false;
  }
}

function bytesOf(base64url: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

const sameBytes = (a: ArrayBuffer | null, b: Uint8Array) =>
  a !== null && a.byteLength === b.length && new Uint8Array(a).every((byte, i) => byte === b[i]);

async function subscribe(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const key = bytesOf(publicKey);
  const existing = await pushManager.getSubscription();
  if (existing && sameBytes(existing.options.applicationServerKey, key)) return existing;
  // Made with an older key: our server can't send to it anymore.
  await existing?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

// Some browsers never answer when their push service is unreachable. Chrome's very first try can
// fail and repeat by itself after almost 30 seconds, so wait longer than that.
const SUBSCRIBE_TIMEOUT_MS = 45_000;

// Asks for permission (so call it straight from a tap), subscribes and tells the server.
export async function turnOnAlert(
  slug: string,
  partyId: string,
  publicKey: string,
  language: Language,
): Promise<"on" | "offer" | "denied" | "failed"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const permission = await Notification.requestPermission();
    // "default" = they closed the question without answering, so they can still tap again.
    if (permission !== "granted") return permission === "denied" ? "denied" : "offer";
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), SUBSCRIBE_TIMEOUT_MS);
    });
    const subscription = await Promise.race([subscribe(publicKey), tooLong]);
    const saved = await postJson(`/api/r/${slug}/parties/${partyId}/alert`, { subscription, language });
    if (!saved.ok) return "failed";
    try {
      window.localStorage.setItem(flagKey(partyId), "1");
    } catch {
      // Only means the page offers the button again after a reload.
    }
    return "on";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
