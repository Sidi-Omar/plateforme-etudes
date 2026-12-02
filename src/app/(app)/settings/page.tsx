import { redirect } from "next/navigation";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { isDemoMode } from "@/lib/mode";
import { alignCenterLogos, savePlatformSettings } from "@/server/actions/centers";
import { requireProfile } from "@/server/queries";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; buckets?: string }>;
}) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin") redirect("/");
  const query = await searchParams;
  return (
    <div>
      <PageHeader title={ctx.t("platformSettings.title")} />
      <p className="mb-4 text-sm text-muted-foreground">{ctx.t("platformSettings.hint")}</p>
      <ErrorNote code={query.error} t={ctx.t} />
      {query.saved ? (
        <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("platformSettings.saved")}</p>
      ) : null}
      <form action={savePlatformSettings} className="grid max-w-xl gap-4 card-edu p-4">
        <Field label={ctx.t("platformSettings.nameAr")}>
          <Input name="name_ar" dir="rtl" required maxLength={80} defaultValue={ctx.brand.nameAr} />
        </Field>
        <Field label={ctx.t("platformSettings.nameFr")}>
          <Input name="name_fr" dir="ltr" required maxLength={80} defaultValue={ctx.brand.nameFr} />
        </Field>
        <Field label={ctx.t("platformSettings.controller")}>
          <Input name="controller_name" maxLength={120} defaultValue={ctx.brand.controllerName} />
          <span className="text-xs text-muted-foreground">{ctx.t("platformSettings.controllerHint")}</span>
        </Field>
        <Field label={ctx.t("platformSettings.cndp")}>
          <Input name="cndp_number" dir="ltr" maxLength={40} defaultValue={ctx.brand.cndpNumber} />
        </Field>
        <Field label={ctx.t("platformSettings.prefix")}>
          <Input
            name="receipt_prefix"
            dir="ltr"
            required
            minLength={2}
            maxLength={12}
            defaultValue={ctx.brand.receiptPrefix}
            className="uppercase"
          />
          <span className="text-xs text-muted-foreground">{ctx.t("platformSettings.prefixHint")}</span>
        </Field>
        <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
      </form>
      {isDemoMode() ? null : (
        <form action={alignCenterLogos} className="mt-6 grid max-w-xl gap-3 card-edu p-4">
          <h2 className="text-lg font-semibold">{ctx.t("platformSettings.buckets")}</h2>
          <p className="text-sm text-muted-foreground">{ctx.t("platformSettings.bucketsHint")}</p>
          {query.buckets ? (
            <p className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("platformSettings.bucketsSaved")}</p>
          ) : null}
          <SubmitButton label={ctx.t("platformSettings.bucketsRun")} pendingLabel={ctx.t("common.saving")} />
        </form>
      )}
    </div>
  );
}
