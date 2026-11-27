import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #D97706 0%, #92400E 100%)",
          color: "#FFFFFF",
          borderRadius: 36,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 78,
            fontWeight: 800,
            lineHeight: 1,
          }}
        >
          ס
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 22,
            fontWeight: 600,
            marginTop: 6,
            opacity: 0.92,
          }}
        >
          סימנייה
        </div>
      </div>
    ),
    { ...size }
  );
}
