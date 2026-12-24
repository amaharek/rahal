import { ImageResponse } from "next/og";

/** Two places joined by a route through a third: the whole game in one picture. */
export const drawIcon = (size: number) =>
  new ImageResponse(
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <rect width="100" height="100" fill="#0d5c5a" />
      <path
        d="M26 68 L48 36 L75 52"
        fill="none"
        stroke="#ffffff"
        strokeWidth="6"
        strokeDasharray="1 11"
        strokeLinecap="round"
      />
      <circle cx="26" cy="68" r="11" fill="#e39b2d" />
      <circle cx="48" cy="36" r="8" fill="#ffffff" />
      <circle cx="75" cy="52" r="11" fill="#e39b2d" />
    </svg>,
    { width: size, height: size },
  );
