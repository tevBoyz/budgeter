import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Home-screen icon for iPhone: a small calendar with an in (green) and out (red) dot.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, background: "#0a5cff", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 116, height: 104, background: "#fff", borderRadius: 18, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ height: 28, background: "#0d0f12" }} />
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "space-around" }}>
            <div style={{ width: 24, height: 24, borderRadius: 12, background: "#00975a" }} />
            <div style={{ width: 24, height: 24, borderRadius: 12, background: "#d9221b" }} />
          </div>
        </div>
      </div>
    ),
    size,
  );
}
