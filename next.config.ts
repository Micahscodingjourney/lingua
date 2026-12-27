import type { NextConfig } from "next";

/** Files the server reads from disk while it runs, so they have to be shipped with it. */
const DICTIONARIES = ["./node_modules/kuromoji/dict/*.dat.gz", "./data/words/common.tsv"];

const nextConfig: NextConfig = {
  // Dev only: let phones and tablets on the same Wi-Fi load the dev server's
  // JavaScript (http://<your LAN IP>:3000). Without this, Next.js blocks the
  // /_next/* requests from a LAN IP, the page never hydrates, and buttons such
  // as "Sign in" do nothing. Has no effect on production builds.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  // The Japanese word splitter loads its dictionary with fs, which only works unbundled.
  serverExternalPackages: ["kuromoji"],
  outputFileTracingIncludes: {
    "/api/speech/kana": DICTIONARIES,
    "/api/watch/**": DICTIONARIES,
  },
};

export default nextConfig;
