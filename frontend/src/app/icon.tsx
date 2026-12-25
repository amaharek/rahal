import { drawIcon } from "@/lib/icon";

// A plain file, so the phone apps can hold it too.
export const dynamic = "force-static";

const SIZES = [32, 192, 512];

export const generateImageMetadata = () =>
  SIZES.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: "image/png",
  }));

export default async function Icon({ id }: { id: Promise<string> }) {
  return drawIcon(Number(await id));
}
