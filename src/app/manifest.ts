import type { MetadataRoute } from "next";
import { brandLabel } from "@/lib/brand";
import { getLocale } from "@/lib/i18n/locale";
import { dictionaries } from "@/lib/i18n";
import { getPlatformBrand } from "@/server/brand";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const locale = await getLocale();
  const name = brandLabel(await getPlatformBrand(), locale);
  const app = dictionaries[locale].app;
  const description = typeof app === "object" && typeof app.tagline === "string" ? app.tagline : name;
  return {
    name,
    short_name: name,
    description,
    start_url: "/",
    display: "standalone",
    background_color: "#f3efe6",
    theme_color: "#0e4d3c",
    lang: locale,
    dir: locale === "ar" ? "rtl" : "ltr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
