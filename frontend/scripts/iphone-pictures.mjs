/** Draws the iPhone app's icon and start screen. Run it again if src/lib/icon.tsx changes. */
import sharp from "sharp";

const assets = "../mobile/ios/App/App/Assets.xcassets";
const route = `
  <path d="M26 68 L48 36 L75 52" fill="none" stroke="#fff" stroke-width="6"
    stroke-dasharray="1 11" stroke-linecap="round"/>
  <circle cx="26" cy="68" r="11" fill="#e39b2d"/>
  <circle cx="48" cy="36" r="8" fill="#fff"/>
  <circle cx="75" cy="52" r="11" fill="#e39b2d"/>`;
const picture = (size, viewBox) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${viewBox}">
       <rect x="-500" y="-500" width="1100" height="1100" fill="#0d5c5a"/>${route}</svg>`,
    ),
  )
    .flatten({ background: "#0d5c5a" })
    .png({ palette: true });

await picture(1024, "0 0 100 100").toFile(`${assets}/AppIcon.appiconset/AppIcon-512@2x.png`);
// The start screen is one big square that every phone crops from the middle.
await picture(2732, "-350 -347 800 800").toFile(`${assets}/Splash.imageset/splash.png`);
