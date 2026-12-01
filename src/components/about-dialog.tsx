"use client";

import { useI18n } from "@/lib/i18n/provider";
import { CenterMark } from "./center-mark";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

/** 1.2.4a: a tap on the version number opens « À propos » (what the app is for, the connected centre, version and date). */
export function AboutDialog({
  version,
  versionLabel,
  versionDate,
  center,
  markSrc,
  className,
  children,
}: {
  version: string;
  versionLabel: string;
  versionDate: string;
  center: string;
  markSrc: string | null;
  className?: string;
  children?: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  const [y, m, d] = versionDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale === "ar" ? "ar-MA" : "fr-MA", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const uses = ["sessions", "presence", "recitations", "revisions", "payments", "stats"] as const;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className={className ?? "inline-flex items-center gap-2 underline-offset-2 hover:underline"}
          data-testid="app-version"
          aria-label={t("about.open")}
        >
          {children}
          <span>{versionLabel}</span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto text-primary" dir={locale === "ar" ? "rtl" : "ltr"} data-testid="about-dialog">
        <DialogHeader>
          <div className="flex items-center gap-3 pe-6">
            <CenterMark name={center} src={markSrc} className="size-12" />
            <div className="min-w-0">
              <DialogTitle>{t("about.title")}</DialogTitle>
              <p className="text-sm font-semibold break-words" data-testid="about-center">{center}</p>
            </div>
          </div>
          <DialogDescription className="mt-2 text-muted-foreground">{t("about.dedicated", { center })}</DialogDescription>
        </DialogHeader>
        <p className="mb-2 text-sm">{t("about.purpose")}</p>
        <ul className="mb-4 grid gap-1.5 text-sm" data-testid="about-uses">
          {uses.map((key) => (
            <li key={key} className="flex gap-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-accent" aria-hidden />
              <span>{t(`about.use.${key}`)}</span>
            </li>
          ))}
        </ul>
        <p className="rounded-lg bg-muted px-3 py-2 text-sm" data-testid="about-version">
          {t("about.version", { version, date })}
        </p>
      </DialogContent>
    </Dialog>
  );
}
