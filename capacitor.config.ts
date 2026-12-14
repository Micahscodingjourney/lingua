import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The iOS app is a native shell around the deployed Lingua website. It loads
 * the live site (server actions, API routes and Supabase auth all keep
 * working), and adds native pieces the web can't do on iPhone: Sign in with
 * Apple, a system sign-in sheet for Google, real haptics and reminders.
 *
 * Set LINGUA_APP_URL when you run `npx cap sync ios` to point it elsewhere.
 * The default is the production site on Vercel. For testing against your
 * Mac's dev server, use http://<Mac LAN IP>:3000 (cleartext is allowed only
 * for http URLs).
 */
const appUrl = process.env.LINGUA_APP_URL ?? "https://lingua-xi-rust.vercel.app";

const config: CapacitorConfig = {
  appId: "com.micahscodingjourney.lingua",
  appName: "Lingua",
  // Bundled into the app: shown only when the site can't be reached.
  webDir: "native/www",
  server: {
    url: appUrl,
    cleartext: appUrl.startsWith("http://"),
    errorPath: "offline.html",
  },
  ios: {
    // Lets the server tell the app apart from Safari (see lib/native/platform.ts).
    appendUserAgent: "LinguaiOS",
    contentInset: "never",
    backgroundColor: "#F7F4EC",
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
