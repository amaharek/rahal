import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The phone apps hold every page as a plain file. Files named *.web.* need a server to answer,
// so they belong to the website only.
const forApps = Boolean(process.env.NEXT_PUBLIC_RAHAL_SITE);

const config: NextConfig = {
  output: forApps ? "export" : "standalone",
  pageExtensions: forApps ? ["tsx", "ts"] : ["web.tsx", "web.ts", "tsx", "ts"],
  // Always written into the pages, so the website leaves the apps' code out.
  env: { NEXT_PUBLIC_RAHAL_SITE: process.env.NEXT_PUBLIC_RAHAL_SITE ?? "" },
  poweredByHeader: false,
  typedRoutes: false,
};

export default createNextIntlPlugin("./src/i18n/request.ts")(config);
