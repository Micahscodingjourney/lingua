// After `cap sync ios`, write the site address into the bundled offline page
// so its "Try again" button knows where to go. Reads the config Capacitor just
// generated, so it always matches capacitor.config.ts and LINGUA_APP_URL.
import { readFileSync, writeFileSync } from "node:fs";

const config = JSON.parse(readFileSync("ios/App/App/capacitor.config.json", "utf8"));
const url = config.server?.url;
if (!url) throw new Error("capacitor.config.json has no server.url; run `npx cap sync ios` first.");

const page = "ios/App/App/public/offline.html";
writeFileSync(page, readFileSync(page, "utf8").replaceAll("__LINGUA_APP_URL__", url));
console.log(`offline.html will retry ${url}`);
