import { getLocale } from "@/lib/i18n/locale";
import { dictionaries } from "@/lib/i18n";

export default async function Loading() {
  const locale = await getLocale();
  const chrome = dictionaries[locale].chrome;
  const label = typeof chrome === "object" && typeof chrome.loading === "string" ? chrome.loading : "…";
  return (
    <div className="grid gap-3" role="status" aria-live="polite">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="h-8 w-48 animate-pulse rounded bg-secondary" />
      <div className="surface h-28 animate-pulse rounded-lg bg-secondary" />
      <div className="surface h-28 animate-pulse rounded-lg bg-secondary" />
    </div>
  );
}
