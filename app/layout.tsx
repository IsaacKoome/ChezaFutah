import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://chezafutah.vercel.app"),
  title: "ChezaFutah V3 — Mtaani Football, Reimagined",
  description:
    "A motion-captured 3D Kenyan street-football game with expressive players, stadium atmosphere and the original scorer-becomes-keeper rules.",
  openGraph: {
    title: "ChezaFutah V3",
    description: "Motion-captured mtaani football. Score. Take the gloves. Defend your lead.",
    type: "website",
    images: [
      {
        url: "/og.png",
        width: 1664,
        height: 933,
        alt: "ChezaFutah V3 footballers competing under Nairobi floodlights",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ChezaFutah V3",
    description: "Motion-captured mtaani football, reimagined in 3D.",
    images: ["/og.png"],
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
