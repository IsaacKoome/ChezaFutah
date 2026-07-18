import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChezaFutah — Mtaani Football",
  description: "Funga, linda, kisha rudi uwanjani. A Kenyan street-football game where every player fights for their own goal.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sw">
      <body>{children}</body>
    </html>
  );
}
