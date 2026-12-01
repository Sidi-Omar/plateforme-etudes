"use client";

import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="card-edu p-6">
      <p className="mb-4">{t("errors.page")}</p>
      <Button type="button" onClick={() => reset()}>
        {t("common.retry")}
      </Button>
    </div>
  );
}
