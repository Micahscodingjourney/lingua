import type { MetadataRoute } from "next";

/**
 * Lets people install Lingua, and puts it in Android's share menu once they
 * have: a video shared from the YouTube app opens in the cinema.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lingua",
    short_name: "Lingua",
    description: "Learn to write, read, hear and say Japanese",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#f7f4ec",
    theme_color: "#f7f4ec",
    icons: [
      { src: "/icons/lingua-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/lingua-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/lingua-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // YouTube puts the link in `text`. Other apps use `url`.
    share_target: { action: "/dashboard/watch", method: "GET", params: { title: "title", text: "text", url: "link" } },
  };
}
