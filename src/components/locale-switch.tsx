"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { setLocale } from "@/server/actions";
import { useI18n } from "@/lib/i18n/provider";

function Switch() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const next = search ? `${pathname}?${search}` : pathname;
  const { locale } = useI18n();
  return (
    <div className="flex rounded-md border border-border bg-card p-0.5 text-sm">
      {(["ar", "fr"] as const).map((value) => (
        <form key={value} action={setLocale}>
          <input type="hidden" name="locale" value={value} />
          <input type="hidden" name="next" value={next} />
          <button
            className={`rounded px-2 py-1 ${locale === value ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            type="submit"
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
