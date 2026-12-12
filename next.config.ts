import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev only: let phones and tablets on the same Wi-Fi load the dev server's
  // JavaScript (http://<your LAN IP>:3000). Without this, Next.js blocks the
  // /_next/* requests from a LAN IP, the page never hydrates, and buttons such
  // as "Sign in" do nothing. Has no effect on production builds.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
};

export default nextConfig;
