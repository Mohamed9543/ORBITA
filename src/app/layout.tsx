import type { Metadata, Viewport } from "next";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource/spectral/400.css";
import "@fontsource/spectral/500.css";
import "@fontsource/spectral/400-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ORBITA — observatoire du Système solaire",
  description:
    "Explorer le Système solaire en 3D avec les éphémérides NASA/JPL Horizons et les fiches NASA, servies par Redis.",
};

export const viewport: Viewport = {
  themeColor: "#060a14",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
