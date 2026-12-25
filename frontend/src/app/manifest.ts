import type { MetadataRoute } from "next";

// A plain file, so the phone apps can hold it too.
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "رحّال · Rahal",
    short_name: "رحّال",
    description: "لغز الجغرافيا اليومي",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f6f5",
    theme_color: "#0d5c5a",
    icons: [192, 512].flatMap((size) => [
      {
        src: `/icon/${size}`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose: "any" as const,
      },
      {
        src: `/icon/${size}`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose: "maskable" as const,
      },
    ]),
  };
}
