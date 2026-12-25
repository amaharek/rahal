import type { CapacitorConfig } from "@capacitor/cli";

// Local builds talk to http://localhost, which pages from an https address may not do.
const local = (process.env.NEXT_PUBLIC_RAHAL_SITE ?? "").startsWith("http://");

const config: CapacitorConfig = {
  // Can't change once the app is in a store. The server knows it too: RAHAL_APP_ID.
  appId: "app.rahal.game",
  appName: "Rahal",
  webDir: "out",
  android: { path: "../mobile/android" },
  ios: { path: "../mobile/ios" },
  server: { androidScheme: local ? "http" : "https" },
  // What shows behind the pages while they load.
  backgroundColor: "#f3f6f5",
  // Players' keys pass through here, so nothing is written to the phone's log in a release.
  loggingBehavior: "debug",
  plugins: {
    // Pages draw to the edges and keep clear of the bars themselves.
    SystemBars: { insetsHandling: "css" },
    // Hidden as soon as the first page is alive. The time is only a safety net.
    SplashScreen: { launchShowDuration: 4000, backgroundColor: "#0d5c5a" },
    LocalNotifications: { smallIcon: "ic_notification", iconColor: "#0D5C5A" },
  },
};

export default config;
