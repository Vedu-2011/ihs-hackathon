"use client";

import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";

// Client-only wrapper: qrcode.react renders with React hooks.
export function JoinQrCode({
  url,
  size,
  title = "QR code to join the demo line",
  className,
}: {
  url: string;
  size: number;
  title?: string;
  className?: string;
}) {
  return <QRCodeSVG value={url} size={size} title={title} className={cn("h-auto w-full max-w-[220px]", className)} />;
}
