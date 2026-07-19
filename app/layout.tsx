import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://chezafutah.vercel.app"),
  title: "ChezaFutah V2 — Mtaani Football, Reimagined",
  description:
    "A next-generation 3D Kenyan street-football game. Score, take the gloves, and defend your lead—every player for themselves.",
  openGraph: {
    title: "ChezaFutah V2",
    description: "Score. Take the gloves. Defend your lead.",
    type: "website",
    images: [
      {
        url: "/chezafutah-v2-social.png",
        width: 1664,
        height: 933,
        alt: "ChezaFutah V2 footballer sprinting under Nairobi floodlights",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ChezaFutah V2",
    description: "Mtaani football, reimagined in 3D.",
    images: ["/chezafutah-v2-social.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#071a16",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sw">
      <body>{children}</body>
    </html>
  );
}
