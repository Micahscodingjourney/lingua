import type { Metadata, Viewport } from "next";
import { DM_Sans, DM_Serif_Display, Noto_Serif_JP } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const dmSerifDisplay = DM_Serif_Display({
  variable: "--font-dm-serif",
  subsets: ["latin"],
  weight: "400",
});

const notoSerifJp = Noto_Serif_JP({
  variable: "--font-noto-serif-jp",
  weight: ["400", "600"],
  preload: false,
});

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
    <html lang="en" suppressHydrationWarning className={`${dmSans.variable} ${dmSerifDisplay.variable} ${notoSerifJp.variable} h-full`}>
      <body className="min-h-full bg-paper text-ink font-sans antialiased">{children}</body>
    </html>
  );
}
