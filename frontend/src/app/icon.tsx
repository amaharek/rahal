import { drawIcon } from "@/lib/icon";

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
