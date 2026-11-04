"use client";

import { QRCodeSVG } from "qrcode.react";

// Client-only wrapper: qrcode.react renders with React hooks.
export function JoinQrCode({ url, size }: { url: string; size: number }) {
  return <QRCodeSVG value={url} size={size} title="QR code to join the demo line" className="h-auto w-full max-w-[220px]" />;
}
