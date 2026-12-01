import Link from "next/link";
import { LocaleSwitch } from "@/components/locale-switch";
import { brandLabel } from "@/lib/brand";
import { translate } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/locale";
import { getPlatformBrand } from "@/server/brand";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const locale = await getLocale();
  const t = translate(locale);
  const brand = await getPlatformBrand();
  const controller = brand.controllerName || t("privacy.controllerFallback");
  const cndp = brand.cndpNumber || t("privacy.cndpMissing");
  return (
    <main className="mx-auto grid min-h-screen max-w-2xl gap-4 px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("privacy.title")}</h1>
        <LocaleSwitch />
      </div>
      <p className="text-sm text-muted-foreground">{brandLabel(brand, locale)}</p>
      <section className="grid gap-3 rounded-2xl bg-card p-5 text-sm shadow-sm">
        <h2 className="text-lg font-semibold">{t("privacy.controller")}</h2>
        <p>{controller}</p>
        <h2 className="text-lg font-semibold">{t("privacy.purposesTitle")}</h2>
        <p>{t("privacy.purposes")}</p>
        <h2 className="text-lg font-semibold">{t("privacy.retentionTitle")}</h2>
        <p>{t("privacy.retention")}</p>
        <h2 className="text-lg font-semibold">{t("privacy.rightsTitle")}</h2>
        <p>{t("privacy.rights")}</p>
        <h2 className="text-lg font-semibold">{t("privacy.cndpTitle")}</h2>
        <p>{cndp}</p>
      </section>
      <p className="text-sm">
        <Link href="/login" className="text-primary">{t("login.title")}</Link>
      </p>
    </main>
  );
}
