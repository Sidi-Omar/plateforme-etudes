import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { I18nProvider } from "@/lib/i18n/provider";
import { dictionaries, direction } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/locale";
import { brandLabel } from "@/lib/brand";
import { getPlatformBrand } from "@/server/brand";
import { Pwa } from "@/components/pwa";
import { PALETTE_BOOT_SCRIPT } from "@/lib/palette";
import "./globals.css";

const notoSans = localFont({
  src: [
    { path: "../fonts/noto-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/noto-sans-latin-ext-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/noto-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/noto-sans-latin-ext-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/noto-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/noto-sans-latin-ext-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/noto-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "../fonts/noto-sans-latin-ext-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-sans-fr",
  display: "swap",
});

const notoNaskh = localFont({
  src: [
    { path: "../fonts/noto-naskh-arabic-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/noto-naskh-arabic-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/noto-naskh-arabic-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/noto-naskh-arabic-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-sans-ar",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const name = brandLabel(await getPlatformBrand(), locale);
  const app = dictionaries[locale].app;
  const description = typeof app === "object" && typeof app.tagline === "string" ? app.tagline : name;
  return {
    title: { default: name, template: `%s · ${name}` },
    description,
    applicationName: name,
    appleWebApp: { capable: true, title: name, statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  themeColor: "#1F3A5F",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={direction(locale)} className={`${notoSans.variable} ${notoNaskh.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PALETTE_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <I18nProvider locale={locale} dict={dictionaries[locale]}>
          {children}
          <Pwa />
        </I18nProvider>
      </body>
    </html>
  );
}
