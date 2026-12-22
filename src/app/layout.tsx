import type { Metadata, Viewport } from "next";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource/spectral/400.css";
import "@fontsource/spectral/500.css";
import "./globals.css";
import { PreferencesProvider } from "@/components/providers/Preferences";
import { RedisDataProvider } from "@/components/providers/RedisData";
import { MESSAGES, THEME_KEY } from "@/i18n";
import { getLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = MESSAGES[await getLocale()];
  return { title: t.meta.title, description: t.meta.description };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070b15" },
    { media: "(prefers-color-scheme: light)", color: "#eef0f4" },
  ],
  width: "device-width",
  initialScale: 1,
};

/**
 * Runs before first paint: explicit choice from localStorage, otherwise the OS preference.
 * Prevents a flash of the wrong theme. Kept tiny and dependency-free on purpose.
 */
const themeScript = `(function(){var d=document.documentElement;try{var p=localStorage.getItem(${JSON.stringify(
  THEME_KEY,
)});d.dataset.theme=p==="light"||p==="dark"?p:(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark")}catch(e){d.dataset.theme="dark"}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <PreferencesProvider initialLocale={locale}><RedisDataProvider>{children}</RedisDataProvider></PreferencesProvider>
      </body>
    </html>
  );
}
