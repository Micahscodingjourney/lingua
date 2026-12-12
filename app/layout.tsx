import type { Metadata } from "next";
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${dmSerifDisplay.variable} ${notoSerifJp.variable} h-full`}>
      <body className="min-h-full bg-paper text-ink font-sans antialiased">{children}</body>
    </html>
  );
}
