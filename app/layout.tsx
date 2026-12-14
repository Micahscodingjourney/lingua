import type { Metadata, Viewport } from "next";
// Fonts are self-hosted from @fontsource (OFL) instead of next/font/google, so
// production builds never depend on fetching from Google Fonts. The CSS
// variables they fill are set in globals.css.
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource/dm-serif-display/400.css";
import "@fontsource/noto-serif-jp/400.css";
import "@fontsource/noto-serif-jp/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lingua — Read and write Japanese",
  description: "Learn to write Japanese stroke by stroke, then find it in the wild",
};

// viewport-fit=cover lets the iOS app and home-screen PWA draw edge to edge;
// globals.css pads for the safe areas.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f4ec",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Browser extensions (e.g. Katalon Recorder) add attributes to <html> before React loads; ignore those.
  return (
    <html lang="en" suppressHydrationWarning className="h-full">
      <body className="min-h-full bg-paper text-ink font-sans antialiased">{children}</body>
    </html>
  );
}
