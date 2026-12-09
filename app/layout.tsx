import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Card Night",
  description: "Tong-its, Pusoy Dos and Blackjack with friends",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0d3b2a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
