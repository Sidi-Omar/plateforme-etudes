"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { setLocale } from "@/server/actions/auth";
import { useI18n } from "@/lib/i18n/provider";

function Switch() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const next = search ? `${pathname}?${search}` : pathname;
  const { locale } = useI18n();
  return (
    <div className="flex h-11 items-stretch rounded-md border border-border bg-card p-0.5 text-sm" data-testid="locale-switch">
      {(["ar", "fr"] as const).map((value) => (
        <form key={value} action={setLocale} className="flex">
          <input type="hidden" name="locale" value={value} />
          <input type="hidden" name="next" value={next} />
          <button
            className={`h-full min-w-9 rounded px-2 font-medium ${locale === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
            type="submit"
            aria-pressed={locale === value}
            lang={value}
          >
            {value === "ar" ? "ع" : "FR"}
          </button>
        </form>
      ))}
    </div>
  );
}

export function LocaleSwitch() {
  return (
    <Suspense fallback={null}>
      <Switch />
    </Suspense>
  );
}
