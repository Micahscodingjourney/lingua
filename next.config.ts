import type { NextConfig } from "next";

/** Files the server reads from disk while it runs, so they have to be shipped with it. */
const DICTIONARIES = ["./node_modules/kuromoji/dict/*.dat.gz", "./data/words/*.{tsv,txt}"];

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

  // The v1 vocabulary screens gave way to phrase cards.
  async redirects() {
    return [{ source: "/dashboard/vocab/:path*", destination: "/dashboard/phrases", permanent: true }];
  },

  // Recordings never change under the same name (the folder carries a version),
  // so phones keep them and the next play starts at once.
  async headers() {
    return [{ source: "/audio/:path*.mp3", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default nextConfig;
