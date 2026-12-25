import { drawIcon } from "@/lib/icon";

// A plain file, so the phone apps can hold it too.
export const dynamic = "force-static";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return drawIcon(180);
}
