import { ImageResponse } from "next/og";

// Home-screen icon (iOS): same mark as icon.svg, in the accent color.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#047857", position: "relative" }}>
        <div style={{ position: "absolute", left: 56, top: 39, width: 25, height: 101, background: "#fff" }} />
        <div style={{ position: "absolute", left: 56, top: 115, width: 73, height: 25, background: "#fff" }} />
        <div style={{ position: "absolute", left: 115, top: 42, width: 28, height: 28, borderRadius: 14, background: "#a7f3d0" }} />
      </div>
    ),
    size,
  );
}
